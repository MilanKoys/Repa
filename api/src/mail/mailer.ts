import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** Sends through SMTP_URL, or prints to the console when it is not configured (development). */
export function createMailer(): Mailer {
  if (!env.SMTP_URL) return consoleMailer;

  const transport = nodemailer.createTransport(env.SMTP_URL);
  return {
    async send(message) {
      await transport.sendMail({ from: env.MAIL_FROM, ...message });
    },
  };
}

const consoleMailer: Mailer = {
  async send({ to, subject, text }) {
    console.log(`\n--- email (SMTP_URL not set, not sent) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
  },
};
