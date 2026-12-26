import nodemailer from 'nodemailer';
import { config } from '../config';

/**
 * EmailService — Sends verification OTP emails via Gmail SMTP (Nodemailer) or Brevo.
 * Falls back to console logging in development when no email provider is configured.
 */
export const EmailService = {
  async sendVerificationOtp(toEmail: string, otp: string, recipientName?: string): Promise<void> {
    const cleanEmail = toEmail.trim().toLowerCase();
    const subject = `${otp} is your RideNearby verification code`;
    const htmlContent = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #FAF7F2; border: 1px solid #E5DCCB; border-radius: 16px; padding: 28px; color: #2B1D16;">
        <h2 style="margin: 0 0 8px; font-size: 22px; color: #1E3A2F;">RideNearby Verification</h2>
        <p style="margin: 0 0 18px; font-size: 14px; color: #5C4738;">
          Hi ${recipientName ? recipientName.replace(/[<>&]/g, '') : 'there'}, use this 6-digit code to verify your email address:
        </p>
        <div style="background: #FFFFFF; border: 2px solid #1E3A2F; border-radius: 12px; padding: 16px; text-align: center; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #2B1D16;">
          ${otp}
        </div>
        <p style="margin: 18px 0 0; font-size: 12px; color: #7C6350;">
          This code expires in ${config.otpExpiryMinutes} minutes. If you did not request this, you can safely ignore this email.
        </p>
      </div>
    `;

    const hasGmail = Boolean(config.gmailUser && config.gmailAppPassword);
    const useGmail =
      config.emailProvider === 'gmail' || (config.emailProvider !== 'brevo' && hasGmail);

    if (useGmail) {
      if (!config.gmailUser || !config.gmailAppPassword) {
        throw new Error('Gmail SMTP is selected, but GMAIL_USER or GMAIL_APP_PASSWORD is missing.');
      }

      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
          user: config.gmailUser.trim(),
          pass: config.gmailAppPassword.replace(/\s+/g, ''),
        },
      });

      await transporter.sendMail({
        from: `"${config.brevoSenderName || 'RideNearby'}" <${config.gmailUser.trim()}>`,
        to: cleanEmail,
        subject,
        html: htmlContent,
      });
      return;
    }

    if (!config.brevoApiKey) {
      if (config.env === 'production') {
        throw new Error('Email service is not configured. Set GMAIL_USER + GMAIL_APP_PASSWORD or BREVO_API_KEY.');
      }
      console.log(
        `\n📧 [DEV EMAIL OTP fallback] To: ${cleanEmail} | OTP: ${otp} (Expires in ${config.otpExpiryMinutes} mins)\n`
      );
      return;
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': config.brevoApiKey,
      },
      body: JSON.stringify({
        sender: {
          name: config.brevoSenderName,
          email: config.brevoSenderEmail,
        },
        to: [{ email: cleanEmail, name: recipientName || cleanEmail }],
        subject,
        htmlContent,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error('Brevo email error:', response.status, errorText);

      let detail = '';
      try {
        const parsed = JSON.parse(errorText);
        if (parsed?.message) detail = ` ${parsed.message}`;
      } catch {
        // Non-JSON error body
      }

      if (response.status === 401 && /unrecognised IP/i.test(errorText)) {
        throw new Error(
          'Brevo blocked this server IP address. Authorize it (or disable IP blocking) at https://app.brevo.com/security/authorised_ips.'
        );
      }
      throw new Error(`Failed to send verification email via Brevo.${detail}`);
    }
  },
};
