import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import { UserRole } from '@repa/shared';
import { createApp } from '../src/app.js';
import { connectDb } from '../src/config/db.js';
import { hashPassword } from '../src/auth/password.js';
import { signAccessToken } from '../src/auth/tokens.js';
import type { MailMessage, Mailer } from '../src/mail/mailer.js';
import { AttendanceWeekModel } from '../src/models/attendance-week.model.js';
import { PasswordResetTokenModel } from '../src/models/password-reset-token.model.js';
import { SeasonModel } from '../src/models/season.model.js';
import { UserModel } from '../src/models/user.model.js';

export interface TestContext {
  baseUrl: string;
  /** Every email the app tried to send, newest last. */
  sentEmails: MailMessage[];
  /** Sets the date the app considers "today" (YYYY-MM-DD). */
  setToday: (date: string) => void;
  /** fetch() against the test server with JSON + optional bearer token. */
  request: (path: string, options?: RequestOptions) => Promise<TestResponse>;
  close: () => Promise<void>;
}

export interface RequestOptions {
  method?: string;
  token?: string;
  /** Objects are JSON-encoded; strings are sent as-is (for malformed-body tests). */
  body?: unknown;
  headers?: Record<string, string>;
}

export interface TestResponse {
  status: number;
  headers: Headers;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

/** Connects to the per-process test DB and starts the app on a random port. */
export async function startTestServer(): Promise<TestContext> {
  await connectDb();
  await mongoose.connection.dropDatabase();
  await Promise.all(
    [UserModel, PasswordResetTokenModel, SeasonModel, AttendanceWeekModel].map((model) => model.syncIndexes()),
  );

  const sentEmails: MailMessage[] = [];
  const mailer: Mailer = { send: async (message) => void sentEmails.push(message) };
  let today = DEFAULT_TODAY;
  const setToday = (date: string) => {
    today = date;
  };

  const server: Server = await new Promise((resolve) => {
    const s = createApp({ mailer, today: () => today }).listen(0, () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  const request = async (path: string, options: RequestOptions = {}): Promise<TestResponse> => {
    const headers: Record<string, string> = { ...options.headers };
    let body: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] ??= 'application/json';
      body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    }
    if (options.token) headers.Authorization = `Bearer ${options.token}`;

    const res = await fetch(baseUrl + path, { method: options.method ?? 'GET', headers, body });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : undefined };
  };

  const close = async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  };

  return { baseUrl, sentEmails, setToday, request, close };
}

/** The date tests run "on" unless they call setToday (a Wednesday). */
export const DEFAULT_TODAY = '2026-09-16';

/** Default class of users made by createTestUser. */
export const TEST_CLASS = 1;

/** Password of every user made by createTestUser. */
export const TEST_PASSWORD = 'correct horse battery staple';

// Hashed once per process: scrypt is deliberately slow.
let testPasswordHash: Promise<string> | undefined;

/** Inserts a user directly into the DB and returns it with a valid access token. */
export async function createTestUser(roles: UserRole[] = [UserRole.User], email?: string, classNumber = TEST_CLASS) {
  testPasswordHash ??= hashPassword(TEST_PASSWORD);
  const user = await UserModel.create({
    passwordHash: await testPasswordHash,
    email: email ?? `${roles.join('-')}-${Math.random().toString(36).slice(2, 10)}@test.local`,
    firstName: 'Test',
    lastName: roles.includes(UserRole.Admin) ? 'Admin' : 'User',
    class: classNumber,
    roles,
  });
  return { user, token: signAccessToken(user.id).token };
}

/** Removes all documents between tests without dropping indexes. */
export async function clearDatabase(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
