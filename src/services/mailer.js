const nodemailer = require('nodemailer');
const config = require('../config');
const db = require('../db');

const transport = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    })
  : null;

/**
 * Every email is saved to the `emails` table (shown as the "Inbox" on the account page in the demo).
 * If SMTP is configured, it is also really sent.
 */
async function sendMail({ userId, to, subject, html }) {
  db.prepare('INSERT INTO emails (user_id, to_addr, subject, html) VALUES (?,?,?,?)').run(userId ?? null, to, subject, html);
  if (!transport) return;
  try {
    await transport.sendMail({ from: config.smtp.from, to, subject, html });
  } catch (err) {
    console.error('[mail] send failed:', err.message);
  }
}

module.exports = { sendMail };
