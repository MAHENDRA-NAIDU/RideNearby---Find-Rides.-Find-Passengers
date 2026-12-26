import dotenv from 'dotenv';

dotenv.config();

// Validate required env vars
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`❌ Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

const rawCors = process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean) || [];

export const config = {
  port: Number(process.env.PORT) || 3000,
  env: process.env.NODE_ENV || 'development',
  jwtSecret: requireEnv('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',
  refreshTokenExpiryDays: Number(process.env.REFRESH_TOKEN_EXPIRY_DAYS) || 7,
  mongodbUri: requireEnv('MONGODB_URI'),
  redisUrl: process.env.REDIS_URL || undefined,
  corsOrigins: rawCors,
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 100,
  mockOtp: process.env.MOCK_OTP === 'true',
  waitingPinTtlMinutes: Number(process.env.WAITING_PIN_TTL_MINUTES) || 15,
  locationFreshnessMinutes: Number(process.env.LOCATION_FRESHNESS_MINUTES) || 2,
  staleLocationMinutes: Number(process.env.STALE_LOCATION_MINUTES) || 10,
  locationUpdateMaxAgeMinutes: Number(process.env.LOCATION_UPDATE_MAX_AGE_MINUTES) || 5,
  matchingMaxDistanceMeters: Number(process.env.MATCHING_MAX_DISTANCE_METERS) || 3000,
  otpExpiryMinutes: Number(process.env.OTP_EXPIRY_MINUTES) || 5,
  otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS) || 3,
  otpRateLimitMinutes: Number(process.env.OTP_RATE_LIMIT_MINUTES) || 10,
  otpRateLimitMaxRequests: Number(process.env.OTP_RATE_LIMIT_MAX_REQUESTS) || 5,
  smsProvider: process.env.SMS_PROVIDER || (process.env.MOCK_OTP === 'true' ? 'mock' : 'console'),
  // Indian DLT Provider Settings (Fast2SMS)
  fast2smsApiKey: process.env.FAST2SMS_API_KEY || undefined,
  fast2smsSenderId: process.env.FAST2SMS_SENDER_ID || undefined,
  fast2smsMessageTemplateId: process.env.FAST2SMS_MESSAGE_TEMPLATE_ID || undefined,
  // Alternative Twilio Provider Settings
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || undefined,
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || undefined,
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER || undefined,
  // Brevo Transactional Email (OTP)
  brevoApiKey: process.env.BREVO_API_KEY || undefined,
  brevoSenderEmail: process.env.BREVO_SENDER_EMAIL || 'no-reply@ridenearby.app',
  brevoSenderName: process.env.BREVO_SENDER_NAME || 'RideNearby',
  // Gmail SMTP Transactional Email (OTP via App Password)
  emailProvider: (process.env.EMAIL_PROVIDER || 'auto').toLowerCase(),
  gmailUser: process.env.GMAIL_USER || undefined,
  gmailAppPassword: process.env.GMAIL_APP_PASSWORD || undefined,
  // Google OAuth
  googleClientId: process.env.GOOGLE_CLIENT_ID || undefined,
  // Admin Portal Registration Gate
  adminInviteSecret: process.env.ADMIN_INVITE_SECRET || undefined,
  // Cloudinary Image Upload
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || undefined,
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || undefined,
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || undefined,

  /**
   * Validates production security configuration.
   * Throws detailed error if any requirement fails.
   */
  validateProductionSecurity(): void {
    if (this.env !== 'production') return;

    if (this.mockOtp) {
      throw new Error('FATAL: MOCK_OTP must be false in production.');
    }

    if (this.smsProvider === 'mock') {
      throw new Error('FATAL: SMS_PROVIDER cannot be "mock" in production.');
    }

    if (this.jwtSecret.length < 32) {
      throw new Error('FATAL: JWT_SECRET must be at least 32 characters in production.');
    }

    if (this.corsOrigins.includes('*')) {
      throw new Error('FATAL: Wildcard CORS (*) is strictly disallowed in production. Specify exact domains.');
    }

    if (this.corsOrigins.length === 0) {
      throw new Error('FATAL: CORS_ORIGINS must specify at least one authorized domain in production.');
    }
  },
};

// Validate production security immediately on import when in production
if (config.env === 'production') {
  try {
    config.validateProductionSecurity();
  } catch (err: any) {
    console.error(`❌ Production Configuration Error: ${err.message}`);
    process.exit(1);
  }
}
