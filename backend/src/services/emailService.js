import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { getSupabaseAdmin } from '../config/supabase.js';

let transporter = null;
if (env.smtpHost && env.smtpUser && env.smtpPass) {
  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass
    }
  });
}

export async function sendNotification({ userId, type, recipient, subject, body }) {
  let status = 'queued';
  let errorMessage = null;
  let sentAt = null;

  if (transporter && recipient) {
    try {
      await transporter.sendMail({
        from: env.emailFrom,
        to: recipient,
        subject,
        text: body
      });
      status = 'sent';
      sentAt = new Date().toISOString();
    } catch (err) {
      status = 'failed';
      errorMessage = err.message;
      console.warn(`[Email] Failed to send "${subject}" to ${recipient}:`, err.message);
    }
  } else {
    // SMTP not configured; record notification in DB as queued/logged
    status = 'queued';
    errorMessage = 'SMTP credentials not configured; logged for audit.';
  }

  try {
    const supabase = getSupabaseAdmin();
    await supabase.from('notifications').insert({
      user_id: userId || null,
      type,
      channel: 'email',
      recipient,
      subject,
      body,
      status,
      error_message: errorMessage,
      sent_at: sentAt
    });
  } catch (dbErr) {
    console.warn('[Email] Could not log notification to DB:', dbErr.message);
  }

  return { status, errorMessage };
}
