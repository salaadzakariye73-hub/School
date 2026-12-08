import { Resend } from 'resend';
import { config } from '../config.js';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isResendConfigured(): boolean {
  return Boolean(config.resendApiKey);
}

export function maskEmailAddress(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return '***';
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

export async function sendTeacherVerificationEmail(params: {
  toEmail: string;
  teacherName: string;
  schoolName: string;
  code: string;
  expiresMinutes: number;
}): Promise<void> {
  if (!config.resendApiKey) {
    throw new Error(
      'Resend email service is not configured on the server. Please add RESEND_API_KEY to your server environment or Secrets.'
    );
  }

  const resend = new Resend(config.resendApiKey);
  const safeSchool = escapeHtml(params.schoolName || 'Dugsiga SMS');
  const safeTeacher = escapeHtml(params.teacherName || 'Teacher');
  const safeCode = escapeHtml(params.code);

  const subject = `${params.schoolName || 'Dugsiga SMS'} — Teacher Login Verification Code: ${params.code}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f4f7fb; padding: 32px 16px; color: #0f172a;">
      <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);">
        <div style="background: linear-gradient(135deg, #4f46e5, #2563eb); padding: 24px 28px; color: #ffffff;">
          <div style="font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.85;">${safeSchool}</div>
          <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 700;">Teacher Sign-In Verification</h1>
        </div>
        <div style="padding: 28px;">
          <p style="margin: 0 0 12px; font-size: 15px; line-height: 1.6;">
            Salaan <strong>${safeTeacher}</strong>,
          </p>
          <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
            Use the 6-digit verification code below to finish signing in to your Teacher Portal. /
            Isticmaal koodka 6-da lambar ah ee hoose si aad u dhammaystirto gelitaankaaga Macallinka.
          </p>
          <div style="background: #f1f5f9; border: 1px dashed #6366f1; border-radius: 14px; padding: 18px; text-align: center; margin-bottom: 20px;">
            <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #1e293b;">${safeCode}</span>
          </div>
          <p style="margin: 0 0 8px; font-size: 13px; color: #64748b;">
            This code expires in <strong>${params.expiresMinutes} minutes</strong>. Never share this code with anyone.
          </p>
          <p style="margin: 0; font-size: 12px; color: #94a3b8;">
            If you did not try to sign in, you can safely ignore this email or ask the School Admin to update your password.
          </p>
        </div>
      </div>
    </div>
  `;

  const text = [
    `${params.schoolName || 'Dugsiga SMS'} — Teacher Login Verification`,
    '',
    `Salaan ${params.teacherName || 'Teacher'},`,
    `Your verification code is: ${params.code}`,
    `This code expires in ${params.expiresMinutes} minutes.`,
    '',
    'If you did not attempt to sign in, please ignore this message.',
  ].join('\n');

  const { error } = await resend.emails.send({
    from: config.resendFromEmail,
    to: [params.toEmail],
    subject,
    html,
    text,
  });

  if (error) {
    throw new Error(error.message || 'Failed to send verification email via Resend.');
  }
}
