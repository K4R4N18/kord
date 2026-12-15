const config = require('../config/env');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Send a password reset link. Uses the Resend HTTP API when RESEND_API_KEY is
 * set. Returns { sent: false, reason } when mail is not configured or fails;
 * it never throws, so a mail outage does not break the request.
 */
async function sendPasswordResetEmail({ to, name, resetUrl, ttlMinutes }) {
  if (!config.resendApiKey) {
    return { sent: false, reason: 'not_configured' };
  }

  const subject = 'Reset your Kord password';
  const text =
    `Hi ${name || 'there'},\n\n` +
    `Someone asked to reset the password for your Kord account.\n` +
    `Open this link to choose a new password:\n${resetUrl}\n\n` +
    `The link works once and expires in ${ttlMinutes} minutes.\n` +
    `If you did not ask for this, you can ignore this email.\n`;

  const html =
    `<p>Hi ${escapeHtml(name || 'there')},</p>` +
    `<p>Someone asked to reset the password for your Kord account.</p>` +
    `<p><a href="${escapeHtml(resetUrl)}">Choose a new password</a></p>` +
    `<p>The link works once and expires in ${ttlMinutes} minutes.<br/>` +
    `If you did not ask for this, you can ignore this email.</p>`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: config.mailFrom, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return { sent: false, reason: `resend_${res.status}: ${detail.slice(0, 200)}` };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: `network: ${err.message}` };
  }
}

module.exports = { sendPasswordResetEmail };
