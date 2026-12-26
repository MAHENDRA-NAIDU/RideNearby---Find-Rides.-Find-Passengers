import crypto from 'crypto';
import { OtpRecord } from '../models/OtpRecord';
import { normalizePhoneNumber } from '../types/geo';
import { config } from '../config';
import { getSmsProvider } from './sms';
import { EmailService } from './emailService';

export interface RequestOtpResult {
  success: boolean;
  message: string;
}

export interface VerifyOtpResult {
  valid: boolean;
  error?: string;
}

export class OtpService {
  /**
   * Hashes an OTP with phone number and secret salt using SHA-256.
   */
  static hashOtp(phoneNumber: string, otp: string): string {
    return crypto
      .createHmac('sha256', config.jwtSecret)
      .update(`${phoneNumber}:${otp}`)
      .digest('hex');
  }

  /**
   * Generates a cryptographically secure 6-digit OTP.
   */
  static generateSecureOtp(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Requests an OTP for a given phone number.
   * Invalidates any existing unexpired OTP for this phone.
   */
  static async requestOtp(phoneNumber: string, ipAddress?: string): Promise<RequestOtpResult> {
    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    if (!normalizedPhone) {
      return { success: false, message: 'Invalid phone number format.' };
    }

    // Rate-limiting check: ensure no more than N requests within the window
    const windowStart = new Date(Date.now() - config.otpRateLimitMinutes * 60 * 1000);
    const recentRequestsCount = await OtpRecord.countDocuments({
      phoneNumber: normalizedPhone,
      createdAt: { $gte: windowStart },
    });

    if (recentRequestsCount >= config.otpRateLimitMaxRequests) {
      return {
        success: false,
        message: 'Too many OTP requests. Please wait a few minutes before trying again.',
      };
    }

    // Invalidate any existing unused OTPs for this phone number
    await OtpRecord.updateMany(
      {
        phoneNumber: normalizedPhone,
        isUsed: false,
      },
      {
        $set: { isUsed: true },
      }
    );

    // Generate new OTP
    const otp = this.generateSecureOtp();
    const hashedOtp = this.hashOtp(normalizedPhone, otp);
    const expiresAt = new Date(Date.now() + config.otpExpiryMinutes * 60 * 1000);

    const otpDoc = new OtpRecord({
      phoneNumber: normalizedPhone,
      hashedOtp,
      attempts: 0,
      maxAttempts: config.otpMaxAttempts,
      expiresAt,
      isUsed: false,
      ipAddress,
    });

    await otpDoc.save();

    // Dispatch via SMS provider
    const smsProvider = getSmsProvider();
    await smsProvider.sendOtp(normalizedPhone, otp);

    return {
      success: true,
      message: 'If the phone number is valid, an OTP has been dispatched.',
    };
  }

  /**
   * Verifies an OTP against the stored hash.
   */
  static async verifyOtp(phoneNumber: string, otp: string): Promise<VerifyOtpResult> {
    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    const now = new Date();

    const record = await OtpRecord.findOne({
      phoneNumber: normalizedPhone,
      isUsed: false,
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .exec();

    if (!record) {
      return {
        valid: false,
        error: 'OTP is expired or has not been requested.',
      };
    }

    // Check maximum attempts limit
    if (record.attempts >= record.maxAttempts) {
      record.isUsed = true;
      await record.save();
      return {
        valid: false,
        error: 'Maximum verification attempts exceeded. Please request a new OTP.',
      };
    }

    // In non-production with mock OTP enabled, permit universal demo OTP '123456'
    if (config.env !== 'production' && config.mockOtp && otp.trim() === '123456') {
      record.isUsed = true;
      await record.save();
      return { valid: true };
    }

    // Compute expected hash
    const expectedHash = this.hashOtp(normalizedPhone, otp.trim());

    // Compare hashes using timingSafeEqual to avoid timing attacks
    const expectedBuffer = Buffer.from(expectedHash, 'hex');
    const actualBuffer = Buffer.from(record.hashedOtp, 'hex');

    const isMatch =
      expectedBuffer.length === actualBuffer.length &&
      crypto.timingSafeEqual(expectedBuffer, actualBuffer);

    if (!isMatch) {
      record.attempts += 1;
      if (record.attempts >= record.maxAttempts) {
        record.isUsed = true; // Burn OTP if max attempts reached
      }
      await record.save();
      return {
        valid: false,
        error: 'Invalid OTP code entered.',
      };
    }

    // Success: Burn the OTP so it cannot be reused
    record.isUsed = true;
    await record.save();

    return { valid: true };
  }

  /**
   * Requests an Email OTP via Brevo for email registration / verification.
   */
  static async requestEmailOtp(
    email: string,
    recipientName?: string,
    ipAddress?: string
  ): Promise<RequestOtpResult> {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, message: 'Invalid email address format.' };
    }

    const windowStart = new Date(Date.now() - config.otpRateLimitMinutes * 60 * 1000);
    const recentCount = await OtpRecord.countDocuments({
      email: cleanEmail,
      createdAt: { $gte: windowStart },
    });

    if (recentCount >= config.otpRateLimitMaxRequests) {
      return {
        success: false,
        message: 'Too many verification requests. Please wait a few minutes before trying again.',
      };
    }

    await OtpRecord.updateMany(
      { email: cleanEmail, isUsed: false },
      { $set: { isUsed: true } }
    );

    const otp = this.generateSecureOtp();
    const hashedOtp = this.hashOtp(cleanEmail, otp);
    const expiresAt = new Date(Date.now() + config.otpExpiryMinutes * 60 * 1000);

    const otpDoc = new OtpRecord({
      email: cleanEmail,
      hashedOtp,
      attempts: 0,
      maxAttempts: config.otpMaxAttempts,
      expiresAt,
      isUsed: false,
      ipAddress,
    });

    await otpDoc.save();
    await EmailService.sendVerificationOtp(cleanEmail, otp, recipientName);

    return {
      success: true,
      message: `Verification code sent to ${cleanEmail}.`,
    };
  }

  /**
   * Verifies an Email OTP against the stored hash.
   */
  static async verifyEmailOtp(email: string, otp: string): Promise<VerifyOtpResult> {
    const cleanEmail = email.trim().toLowerCase();
    const now = new Date();

    const record = await OtpRecord.findOne({
      email: cleanEmail,
      isUsed: false,
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .exec();

    if (!record) {
      return {
        valid: false,
        error: 'Verification code is expired or has not been requested.',
      };
    }

    if (record.attempts >= record.maxAttempts) {
      record.isUsed = true;
      await record.save();
      return {
        valid: false,
        error: 'Maximum verification attempts exceeded. Please request a new code.',
      };
    }

    if (config.env !== 'production' && config.mockOtp && otp.trim() === '123456') {
      record.isUsed = true;
      await record.save();
      return { valid: true };
    }

    const expectedHash = this.hashOtp(cleanEmail, otp.trim());
    const expectedBuffer = Buffer.from(expectedHash, 'hex');
    const actualBuffer = Buffer.from(record.hashedOtp, 'hex');

    const isMatch =
      expectedBuffer.length === actualBuffer.length &&
      crypto.timingSafeEqual(expectedBuffer, actualBuffer);

    if (!isMatch) {
      record.attempts += 1;
      if (record.attempts >= record.maxAttempts) {
        record.isUsed = true;
      }
      await record.save();
      return {
        valid: false,
        error: 'Invalid verification code.',
      };
    }

    record.isUsed = true;
    await record.save();
    return { valid: true };
  }
}

