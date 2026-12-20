import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  /** Address to listen on; the default keeps the API reachable only through a local proxy. */
  HOST: z.string().min(1).default('127.0.0.1'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/repa'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  /** Public URL of the web app, used for links in emails. */
  WEB_APP_URL: z.url().default('http://localhost:4200'),
  /** e.g. smtps://user:pass@smtp.example.com:465. When unset, emails are printed to the console. */
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Repa <no-reply@localhost>'),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(60),
  /** Time zone that decides which day it is, so weeks unlock at local midnight on Monday. */
  APP_TIMEZONE: z.string().default('Europe/Bratislava'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
