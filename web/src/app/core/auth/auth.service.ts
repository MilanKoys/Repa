import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import {
  ApiPath,
  type ApiResponse,
  type ForgotPasswordRequest,
  type LoginRequest,
  type ResetPasswordRequest,
  type LoginResponse,
  type User,
} from '@repa/shared';
import { AppRoute, routeUrl } from '../app-route';

export enum AuthStorageKey {
  Session = 'repa.session',
}

export interface AuthSession {
  accessToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  user: User;
}

const MS_PER_SECOND = 1000;
/** setTimeout overflows above 2^31-1 ms (~24.8 days). */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly session = signal<AuthSession | null>(readStoredSession());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly accessToken = computed(() => this.session()?.accessToken ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);

  constructor() {
    // Persist every change, and sign out automatically when the token expires.
    effect((onCleanup) => {
      const session = this.session();
      writeStoredSession(session);
      if (!session) return;
      const delay = Math.min(Math.max(session.expiresAt - Date.now(), 0), MAX_TIMEOUT_MS);
      const timer = setTimeout(() => this.logout(), delay);
      onCleanup(() => clearTimeout(timer));
    });
  }

  login(credentials: LoginRequest): Observable<User> {
    return this.http.post<ApiResponse<LoginResponse>>(ApiPath.AuthLogin, credentials).pipe(
      map(({ data }) => data),
      tap((data) =>
        this.session.set({
          accessToken: data.accessToken,
          expiresAt: Date.now() + data.expiresIn * MS_PER_SECOND,
          user: data.user,
        }),
      ),
      map((data) => data.user),
    );
  }

  /** Re-fetches the current user (e.g. to pick up role changes). */
  refreshUser(): Observable<User> {
    return this.http.get<ApiResponse<User>>(ApiPath.AuthMe).pipe(
      map(({ data }) => data),
      tap((user) => this.session.update((s) => (s ? { ...s, user } : s))),
    );
  }

  /** Asks the API to email a reset link. Succeeds whether or not the account exists. */
  requestPasswordReset(request: ForgotPasswordRequest): Observable<void> {
    return this.http.post<void>(ApiPath.AuthForgotPassword, request);
  }

  /** Sets a new password using the token from the reset email. */
  resetPassword(request: ResetPasswordRequest): Observable<void> {
    return this.http.post<void>(ApiPath.AuthResetPassword, request);
  }

  logout(): void {
    this.session.set(null);
    void this.router.navigateByUrl(routeUrl(AppRoute.Login));
  }
}

function readStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AuthStorageKey.Session);
    if (!raw) return null;
    const session = JSON.parse(raw) as AuthSession;
    if (!session.accessToken || !session.user || !(session.expiresAt > Date.now())) return null;
    return session;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null): void {
  if (session) localStorage.setItem(AuthStorageKey.Session, JSON.stringify(session));
  else localStorage.removeItem(AuthStorageKey.Session);
}
