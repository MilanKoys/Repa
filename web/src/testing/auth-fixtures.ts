import { TokenType, UserRole, type ApiResponse, type LoginResponse, type User } from '@repa/shared';
import { AuthStorageKey, type AuthSession } from '../app/core/auth/auth.service';

export const TEST_USER: User = {
  id: '65f000000000000000000001',
  email: 'ada@test.local',
  firstName: 'Ada',
  lastName: 'Lovelace',
  class: 3,
  roles: [UserRole.User],
  disabled: false,
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const TEST_TOKEN = 'test.jwt.token';
export const ONE_HOUR_S = 3600;

export function loginResponse(overrides: Partial<LoginResponse> = {}): ApiResponse<LoginResponse> {
  return {
    data: { accessToken: TEST_TOKEN, tokenType: TokenType.Bearer, expiresIn: ONE_HOUR_S, user: TEST_USER, ...overrides },
  };
}

/** Seeds localStorage as if the user had logged in earlier. Call before the service is created. */
export function storeSession(overrides: Partial<AuthSession> = {}): void {
  const session: AuthSession = {
    accessToken: TEST_TOKEN,
    expiresAt: Date.now() + ONE_HOUR_S * 1000,
    user: TEST_USER,
    ...overrides,
  };
  localStorage.setItem(AuthStorageKey.Session, JSON.stringify(session));
}

export const TEST_ADMIN: User = {
  ...TEST_USER,
  id: '65f000000000000000000002',
  email: 'grace@test.local',
  firstName: 'Grace',
  lastName: 'Hopper',
  class: 1,
  roles: [UserRole.Admin],
};
