#!/usr/bin/env bash
# Deploys the commit at origin/main to the server.
#
#   npm run deploy                 # checks, tests, deploys
#   npm run deploy -- --skip-tests # when the tests already passed for this commit
#
# Settings come from deploy.env (git-ignored; copy deploy.env.example). The web app
# is built here because the server's Node is too old for the Angular CLI; the API
# is built on the server. If the new version fails its health check, the previous
# commit and web files are put back.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# ---------- settings ----------
[ -f deploy.env ] && source deploy.env
: "${DEPLOY_HOST:?Set DEPLOY_HOST in deploy.env (e.g. root@203.0.113.7)}"
: "${DEPLOY_APP_DIR:=/root/Project/repa}"
: "${DEPLOY_WEB_DIR:=/var/www/repa-v2}"
: "${DEPLOY_SERVICE:=repa-v2}"
: "${DEPLOY_BASE_HREF:=/v2/}"
: "${DEPLOY_PUBLIC_URL:=https://milankoys.sk/v2}"
: "${DEPLOY_API_PORT:=3001}"
BRANCH=main
HEALTH_PATH=/api/health
HEALTH_TRIES=15

SKIP_TESTS=false
for arg in "$@"; do
  case "$arg" in
    --skip-tests) SKIP_TESTS=true ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

step() { printf '\n\033[1;32m==>\033[0m %s\n' "$*"; }
fail() { printf '\n\033[1;31mDeploy stopped:\033[0m %s\n' "$*" >&2; exit 1; }
remote() { ssh -o BatchMode=yes "$DEPLOY_HOST" "$@"; }

# ---------- 1. what goes live is exactly what's on GitHub ----------
step "Checking the repository"
[ "$(git rev-parse --abbrev-ref HEAD)" = "$BRANCH" ] || fail "switch to $BRANCH first."
[ -z "$(git status --porcelain --untracked-files=no)" ] || fail "commit or stash your changes first."
git fetch --quiet origin "$BRANCH"
LOCAL="$(git rev-parse HEAD)"
REMOTE="$(git rev-parse "origin/$BRANCH")"
[ "$LOCAL" = "$REMOTE" ] || fail "$BRANCH differs from origin/$BRANCH; push (or pull) first."
COMMIT="$(git rev-parse --short HEAD)"
echo "Deploying $COMMIT: $(git log -1 --format=%s)"

DEPLOYED="$(remote "git -C '$DEPLOY_APP_DIR' rev-parse HEAD")" || fail "can't reach $DEPLOY_HOST."
if [ "$DEPLOYED" = "$LOCAL" ]; then echo "The server already runs $COMMIT; deploying it again."; fi
echo "Server now runs $(git rev-parse --short "$DEPLOYED" 2>/dev/null || echo "${DEPLOYED:0:7}")."

# ---------- 2. tests ----------
if [ "$SKIP_TESTS" = false ]; then
  step "Running the tests"
  npm test --silent >/tmp/repa-deploy-tests.log 2>&1 || { tail -40 /tmp/repa-deploy-tests.log; fail "tests failed (full log: /tmp/repa-deploy-tests.log)."; }
  echo "All tests passed."
fi

# ---------- 3. web build (here) ----------
step "Building the web app for $DEPLOY_BASE_HREF"
npm run build --silent -w @repa/shared
(cd web && npx ng build --base-href "$DEPLOY_BASE_HREF" >/tmp/repa-deploy-web.log 2>&1) || { tail -30 /tmp/repa-deploy-web.log; fail "web build failed."; }
WEB_OUT="$ROOT/web/dist/web/browser"
[ -f "$WEB_OUT/index.html" ] || fail "web build produced no index.html."

# ---------- 4. API build (server) ----------
step "Updating and building the API on the server"
remote bash -s -- "$DEPLOY_APP_DIR" "$LOCAL" "$BRANCH" <<'REMOTE'
set -euo pipefail
cd "$1"
git rev-parse HEAD > .deploy-previous
git fetch --quiet origin "$3"
git checkout --quiet --detach "$2"
npm ci --no-audit --no-fund --loglevel=error >/dev/null
npm run build --silent -w @repa/shared
npm run build --silent -w api
REMOTE

step "Uploading the web app"
tar -C "$WEB_OUT" -czf - . | remote "rm -rf '$DEPLOY_WEB_DIR.next' && mkdir -p '$DEPLOY_WEB_DIR.next' && tar -xzf - -C '$DEPLOY_WEB_DIR.next' && chmod -R a+rX '$DEPLOY_WEB_DIR.next'"
rm -rf "$ROOT/web/dist"

# ---------- 5. switch over, check, roll back on failure ----------
step "Switching to $COMMIT"
if ! remote bash -s -- "$DEPLOY_WEB_DIR" "$DEPLOY_SERVICE" "$DEPLOY_API_PORT" "$HEALTH_PATH" "$HEALTH_TRIES" "$DEPLOY_APP_DIR" <<'REMOTE'
set -uo pipefail
WEB="$1" SERVICE="$2" PORT="$3" HEALTH="$4" TRIES="$5" APP="$6"

healthy() {
  for _ in $(seq 1 "$TRIES"); do
    curl -fsS -m 3 "http://127.0.0.1:$PORT$HEALTH" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

rm -rf "$WEB.prev"
mv "$WEB" "$WEB.prev" && mv "$WEB.next" "$WEB"
systemctl restart "$SERVICE"
if healthy; then
  echo "API is healthy."
  exit 0
fi

echo "New version is not healthy; rolling back." >&2
journalctl -u "$SERVICE" --no-pager -n 20 -o cat >&2
rm -rf "$WEB.failed" && mv "$WEB" "$WEB.failed" && mv "$WEB.prev" "$WEB"
cd "$APP" && git checkout --quiet --detach "$(cat .deploy-previous)"
npm ci --no-audit --no-fund --loglevel=error >/dev/null
npm run build --silent -w @repa/shared && npm run build --silent -w api
systemctl restart "$SERVICE"
healthy && echo "Rolled back to $(git rev-parse --short HEAD)." >&2 || echo "ROLLBACK ALSO UNHEALTHY - check the server." >&2
exit 1
REMOTE
then
  fail "the new version didn't start; the previous one is back."
fi

step "Checking the public site"
curl -fsS -m 10 "$DEPLOY_PUBLIC_URL$HEALTH_PATH" >/dev/null || fail "$DEPLOY_PUBLIC_URL$HEALTH_PATH doesn't answer (the API itself is healthy; check nginx)."
curl -fsS -m 10 "$DEPLOY_PUBLIC_URL/" | grep -q "<base href=\"$DEPLOY_BASE_HREF\">" || fail "$DEPLOY_PUBLIC_URL/ doesn't serve the new web app."

printf '\n\033[1;32mDeployed %s\033[0m to %s\n' "$COMMIT" "$DEPLOY_PUBLIC_URL/"
