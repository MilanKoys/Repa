/** Every API endpoint path. Used by the API to register routes and by clients to call them. */
export enum ApiPath {
  Health = '/api/health',
  Users = '/api/users',
  UserById = '/api/users/:id',
  AuthLogin = '/api/auth/login',
  AuthMe = '/api/auth/me',
  AuthForgotPassword = '/api/auth/forgot-password',
  AuthResetPassword = '/api/auth/reset-password',
}

/** Names of the `:param` placeholders used in ApiPath. */
export enum ApiPathParam {
  Id = 'id',
}

/** Prefix shared by all API paths (used e.g. by the web dev-server proxy and HTTP interceptor). */
export const API_PREFIX = '/api';

/** Fills `:param` placeholders, e.g. buildApiPath(ApiPath.UserById, { id }) -> /api/users/<id>. */
export function buildApiPath(path: ApiPath, params: Partial<Record<ApiPathParam, string>> = {}): string {
  return path.replace(/:(\w+)/g, (placeholder, name: string) => {
    const value = params[name as ApiPathParam];
    if (value === undefined) throw new Error(`Missing path parameter "${name}" for ${path}`);
    return encodeURIComponent(value);
  });
}
