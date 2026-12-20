/** Every API endpoint path. Used by the API to register routes and by clients to call them. */
export enum ApiPath {
  Health = '/api/health',
  Users = '/api/users',
  AuthLogin = '/api/auth/login',
  AuthMe = '/api/auth/me',
}

/** Prefix shared by all API paths (used e.g. by the web dev-server proxy and HTTP interceptor). */
export const API_PREFIX = '/api';
