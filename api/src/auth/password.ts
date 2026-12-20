import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const scrypt = (password: string, salt: Buffer, keylen: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCb(password, salt, keylen, options, (err, key) => (err ? reject(err) : resolve(key))),
  );

const ALGORITHM_ID = 'scrypt';
const SEPARATOR = '$';
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
/** Cost parameters are stored with each hash, so they can be raised later without breaking old hashes. */
const DEFAULT_PARAMS = { N: 2 ** 15, r: 8, p: 1 };

const maxmemFor = (N: number, r: number) => 256 * N * r;

/** Returns a self-describing hash: scrypt$N$r$p$<salt b64>$<key b64>. */
export async function hashPassword(password: string): Promise<string> {
  const { N, r, p } = DEFAULT_PARAMS;
  const salt = randomBytes(SALT_LENGTH);
  const key = await scrypt(password, salt, KEY_LENGTH, { N, r, p, maxmem: maxmemFor(N, r) });
  return [ALGORITHM_ID, N, r, p, salt.toString('base64'), key.toString('base64')].join(SEPARATOR);
}

/** Constant-time comparison. Returns false (never throws) for malformed hashes. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [id, n, r, p, saltB64, keyB64] = stored.split(SEPARATOR);
  if (id !== ALGORITHM_ID || !n || !r || !p || !saltB64 || !keyB64) return false;

  const params = { N: Number(n), r: Number(r), p: Number(p) };
  const expected = Buffer.from(keyB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, {
    ...params,
    maxmem: maxmemFor(params.N, params.r),
  });
  return timingSafeEqual(actual, expected);
}

let dummyHash: Promise<string> | undefined;

/**
 * Burns the same time as a real verification. Used when the email is unknown,
 * so response timing does not reveal which emails are registered.
 */
export async function verifyAgainstDummy(password: string): Promise<void> {
  dummyHash ??= hashPassword(randomBytes(SALT_LENGTH).toString('base64'));
  await verifyPassword(password, await dummyHash);
}
