import type { MailMessage } from './mailer.js';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function passwordResetEmail(params: {
  to: string;
  firstName: string;
  resetUrl: string;
  expiresInMinutes: number;
}): MailMessage {
  const { to, firstName, resetUrl, expiresInMinutes } = params;
  const text = [
    `Hi ${firstName},`,
    '',
    'We received a request to reset your Repa password. Open this link to choose a new one:',
    '',
    resetUrl,
    '',
    `The link expires in ${expiresInMinutes} minutes and can be used once.`,
    "If you didn't ask for this, you can ignore this email: your password won't change.",
  ].join('\n');

  const url = escapeHtml(resetUrl);
  const html = `<!doctype html>
<html><body style="font-family:system-ui,sans-serif;color:#15181e;line-height:1.5">
  <p>Hi ${escapeHtml(firstName)},</p>
  <p>We received a request to reset your Repa password.</p>
  <p><a href="${url}" style="display:inline-block;padding:10px 18px;background:#3b5bdb;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Choose a new password</a></p>
  <p style="color:#5b6270;font-size:14px">Or paste this link into your browser:<br>${url}</p>
  <p style="color:#5b6270;font-size:14px">The link expires in ${expiresInMinutes} minutes and can be used once.
  If you didn't ask for this, you can ignore this email: your password won't change.</p>
</body></html>`;

  return { to, subject: 'Reset your Repa password', text, html };
}
