/**
 * Preloaded (via --import) into every test process before any app code runs.
 * Values set here win over api/.env because dotenv never overrides existing vars.
 * Each test file runs in its own process, so each gets its own throwaway database.
 */
import { randomBytes } from 'node:crypto';

const base = process.env.TEST_MONGODB_URL ?? 'mongodb://127.0.0.1:27017';
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = `${base}/repa_test_${process.pid}_${randomBytes(3).toString('hex')}`;
process.env.JWT_SECRET = randomBytes(48).toString('base64');
process.env.JWT_EXPIRES_IN = '1h';
