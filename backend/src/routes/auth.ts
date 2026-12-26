import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { OtpService } from '../services/otpService';
import { TokenService } from '../services/tokenService';
import { User, IUserDocument } from '../models/User';
import { authenticate } from '../middleware/auth';
import { otpRequestRateLimiter, otpVerifyRateLimiter, tokenRefreshRateLimiter } from '../middleware/rateLimiter';
import { normalizePhoneNumber } from '../types/geo';
import { config } from '../config';

const router = Router();

async function issueAuthResponse(user: IUserDocument, req: Request, res: Response): Promise<void> {
  const accessToken = TokenService.generateAccessToken(user);
  const { rawToken: refreshToken } = await TokenService.generateRefreshToken(
    user._id as any,
    undefined,
    {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.socket.remoteAddress,
    }
  );

  res.status(200).json({
    success: true,
    message: 'Authentication successful',
    data: {
      user: {
        id: user._id.toString(),
        name: user.name,
        username: user.username,
        email: user.email,
        avatarUrl: user.avatarUrl,
        phoneNumber: user.phoneNumber,
        role: user.role,
        isPhoneVerified: user.isPhoneVerified,
        isEmailVerified: user.isEmailVerified,
        hasPassword: Boolean(user.passwordHash),
      },
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: '1h',
      },
    },
  });
}

// Validation Schemas
const RequestOtpSchema = z.object({
  phoneNumber: z
    .string()
    .min(10, 'Phone number must have at least 10 digits')
    .max(15, 'Phone number cannot exceed 15 digits'),
});

const VerifyOtpSchema = z.object({
  phoneNumber: z
    .string()
    .min(10, 'Phone number must have at least 10 digits')
    .max(15, 'Phone number cannot exceed 15 digits'),
  otp: z
    .string()
    .length(6, 'OTP must be exactly 6 digits')
    .regex(/^\d{6}$/, 'OTP must contain only numbers'),
  name: z.string().min(2).max(100).optional(),
  role: z.enum(['PASSENGER', 'DRIVER']).optional(),
});

const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(20, 'Invalid refresh token string'),
});

const LogoutSchema = z.object({
  refreshToken: z.string().min(20, 'Invalid refresh token string'),
});

/**
 * POST /api/v1/auth/otp/request
 * Generates and dispatches a 6-digit OTP to the phone number.
 */
router.post('/otp/request', otpRequestRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = RequestOtpSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid input data',
      });
      return;
    }

    const { phoneNumber } = parseResult.data;
    const clientIp = req.ip || req.socket.remoteAddress;

    const result = await OtpService.requestOtp(phoneNumber, clientIp);
    res.status(200).json({
      success: result.success,
      message: result.message,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to process OTP request.',
    });
  }
});

/**
 * POST /api/v1/auth/otp/verify
 * Verifies OTP and registers or logs in the user.
 */
router.post('/otp/verify', otpVerifyRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = VerifyOtpSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid input data',
      });
      return;
    }

    const { phoneNumber, otp, name, role: requestedRole } = parseResult.data;
    const verifyResult = await OtpService.verifyOtp(phoneNumber, otp);

    if (!verifyResult.valid) {
      res.status(400).json({
        success: false,
        error: verifyResult.error || 'Invalid OTP code',
      });
      return;
    }

    // OTP is valid. Find or create the user
    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    let user = await User.findOne({ phoneNumber: normalizedPhone }).exec();

    if (!user) {
      // New user registration (strictly PASSENGER or DRIVER; public cannot assign ADMIN)
      const assignedRole = requestedRole === 'DRIVER' ? 'DRIVER' : 'PASSENGER';
      user = new User({
        name: name?.trim() || (assignedRole === 'DRIVER' ? 'Driver Partner' : 'Passenger'),
        phoneNumber: normalizedPhone,
        role: assignedRole,
        isPhoneVerified: true,
        isActive: true,
      });
      await user.save();
    } else {
      // Existing user login
      if (!user.isActive) {
        res.status(403).json({
          success: false,
          error: 'User account is suspended or deactivated.',
        });
        return;
      }

      // Enforce separate Passenger & Driver login portals
      if (requestedRole && user.role !== requestedRole) {
        const expectedPortal =
          user.role === 'DRIVER'
            ? 'Driver Login'
            : user.role === 'ADMIN'
            ? 'Admin Portal'
            : 'Passenger Login';
        res.status(403).json({
          success: false,
          error: `This phone number is registered as a ${user.role}. Please use the ${expectedPortal}.`,
        });
        return;
      }

      if (!user.isPhoneVerified) {
        user.isPhoneVerified = true;
        await user.save();
      }
    }

    await issueAuthResponse(user, req, res);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to verify OTP.',
    });
  }
});

// ─── EMAIL + USERNAME + PASSWORD REGISTRATION (WITH BREVO OTP) ──────────────

const EmailRegisterRequestOtpSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(30)
    .regex(/^[a-z0-9_.]+$/, 'Username can only use lowercase letters, numbers, _ and .'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  role: z.enum(['PASSENGER', 'DRIVER']).optional(),
});

router.post('/email/register/request-otp', otpRequestRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = EmailRegisterRequestOtpSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid registration details',
      });
      return;
    }

    const { name, username, email } = parseResult.data;

    const existingEmail = await User.findOne({ email }).exec();
    if (existingEmail) {
      res.status(409).json({
        success: false,
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const existingUsername = await User.findOne({ username }).exec();
    if (existingUsername) {
      res.status(409).json({
        success: false,
        error: 'This username is already taken. Please choose another.',
      });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress;
    const result = await OtpService.requestEmailOtp(email, name, clientIp);
    if (!result.success) {
      res.status(400).json({ success: false, error: result.message });
      return;
    }

    res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to send verification email.',
    });
  }
});

const EmailRegisterVerifySchema = EmailRegisterRequestOtpSchema.extend({
  otp: z.string().length(6, 'Verification code must be 6 digits').regex(/^\d{6}$/, 'OTP must be numeric'),
});

router.post('/email/register/verify', otpVerifyRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = EmailRegisterVerifySchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid verification input',
      });
      return;
    }

    const { name, username, email, password, otp, role: requestedRole } = parseResult.data;
    const verifyResult = await OtpService.verifyEmailOtp(email, otp);

    if (!verifyResult.valid) {
      res.status(400).json({
        success: false,
        error: verifyResult.error || 'Invalid verification code',
      });
      return;
    }

    const existingEmail = await User.findOne({ email }).exec();
    if (existingEmail) {
      res.status(409).json({ success: false, error: 'An account with this email already exists.' });
      return;
    }

    const existingUsername = await User.findOne({ username }).exec();
    if (existingUsername) {
      res.status(409).json({ success: false, error: 'This username is already taken.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const assignedRole = requestedRole === 'DRIVER' ? 'DRIVER' : 'PASSENGER';

    const user = new User({
      name,
      username,
      email,
      passwordHash,
      role: assignedRole,
      isEmailVerified: true,
      isPhoneVerified: false,
      isActive: true,
    });
    await user.save();

    await issueAuthResponse(user, req, res);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to complete email registration.',
    });
  }
});

// ─── ADMIN PORTAL REGISTRATION (INVITE KEY + EMAIL OTP) ──────────────────────

const AdminRegisterRequestOtpSchema = EmailRegisterRequestOtpSchema.omit({ role: true }).extend({
  inviteCode: z.string().trim().min(4, 'Admin invite key is required').max(128),
});

const AdminRegisterVerifySchema = AdminRegisterRequestOtpSchema.extend({
  otp: z.string().length(6, 'Verification code must be 6 digits').regex(/^\d{6}$/, 'OTP must be numeric'),
});

function verifyAdminInviteCode(providedCode: string): { ok: boolean; error?: string } {
  if (!config.adminInviteSecret) {
    return {
      ok: false,
      error: 'Admin registration is disabled. Set ADMIN_INVITE_SECRET in backend/.env to enable it.',
    };
  }
  const a = Buffer.from(providedCode.trim(), 'utf8');
  const b = Buffer.from(config.adminInviteSecret.trim(), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Invalid admin invite key.' };
  }
  return { ok: true };
}

router.post('/admin/register/request-otp', otpRequestRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = AdminRegisterRequestOtpSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid admin registration details',
      });
      return;
    }

    const { name, username, email, inviteCode } = parseResult.data;
    const inviteCheck = verifyAdminInviteCode(inviteCode);
    if (!inviteCheck.ok) {
      res.status(403).json({ success: false, error: inviteCheck.error });
      return;
    }

    const existingEmail = await User.findOne({ email }).exec();
    if (existingEmail) {
      res.status(409).json({
        success: false,
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const existingUsername = await User.findOne({ username }).exec();
    if (existingUsername) {
      res.status(409).json({
        success: false,
        error: 'This username is already taken. Please choose another.',
      });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress;
    const result = await OtpService.requestEmailOtp(email, name, clientIp);
    if (!result.success) {
      res.status(400).json({ success: false, error: result.message });
      return;
    }

    res.status(200).json({ success: true, message: result.message });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to send admin verification email.',
    });
  }
});

router.post('/admin/register/verify', otpVerifyRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = AdminRegisterVerifySchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid verification input',
      });
      return;
    }

    const { name, username, email, password, inviteCode, otp } = parseResult.data;
    const inviteCheck = verifyAdminInviteCode(inviteCode);
    if (!inviteCheck.ok) {
      res.status(403).json({ success: false, error: inviteCheck.error });
      return;
    }

    const verifyResult = await OtpService.verifyEmailOtp(email, otp);
    if (!verifyResult.valid) {
      res.status(400).json({
        success: false,
        error: verifyResult.error || 'Invalid verification code',
      });
      return;
    }

    const existingEmail = await User.findOne({ email }).exec();
    if (existingEmail) {
      res.status(409).json({ success: false, error: 'An account with this email already exists.' });
      return;
    }

    const existingUsername = await User.findOne({ username }).exec();
    if (existingUsername) {
      res.status(409).json({ success: false, error: 'This username is already taken.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = new User({
      name,
      username,
      email,
      passwordHash,
      role: 'ADMIN',
      isEmailVerified: true,
      isPhoneVerified: false,
      isActive: true,
    });
    await user.save();

    await issueAuthResponse(user, req, res);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to complete admin registration.',
    });
  }
});

// ─── EMAIL / USERNAME + PASSWORD LOGIN ───────────────────────────────────────

const EmailLoginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or username'),
  password: z.string().min(1, 'Password is required'),
  role: z.enum(['PASSENGER', 'DRIVER', 'ADMIN']).optional(),
});

router.post('/email/login', otpVerifyRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = EmailLoginSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid login credentials',
      });
      return;
    }

    const { identifier, password, role: requestedRole } = parseResult.data;
    const cleanId = identifier.toLowerCase();

    const user = await User.findOne({
      $or: [{ email: cleanId }, { username: cleanId }],
    })
      .select('+passwordHash')
      .exec();

    if (!user || !user.passwordHash) {
      res.status(401).json({
        success: false,
        error: 'Invalid email/username or password.',
      });
      return;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: 'Invalid email/username or password.',
      });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ success: false, error: 'User account is suspended or deactivated.' });
      return;
    }

    if (requestedRole && user.role !== requestedRole) {
      const expectedPortal =
        user.role === 'DRIVER' ? 'Driver Login' : user.role === 'ADMIN' ? 'Admin Portal' : 'Passenger Login';
      res.status(403).json({
        success: false,
        error: `This account is registered as a ${user.role}. Please use the ${expectedPortal}.`,
      });
      return;
    }

    await issueAuthResponse(user, req, res);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to sign in.',
    });
  }
});

// ─── GOOGLE OAUTH SIGN-IN ────────────────────────────────────────────────────

const GoogleAuthSchema = z.object({
  idToken: z.string().min(20, 'Missing Google ID token'),
  role: z.enum(['PASSENGER', 'DRIVER']).optional(),
});

router.post('/google', otpVerifyRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = GoogleAuthSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid Google token',
      });
      return;
    }

    const { idToken, role: requestedRole } = parseResult.data;
    const tokenRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );

    if (!tokenRes.ok) {
      res.status(401).json({ success: false, error: 'Invalid or expired Google sign-in token.' });
      return;
    }

    const payload: any = await tokenRes.json();
    if (config.googleClientId && payload.aud !== config.googleClientId) {
      res.status(401).json({ success: false, error: 'Google token audience mismatch.' });
      return;
    }

    if (payload.email_verified !== 'true' && payload.email_verified !== true) {
      res.status(401).json({ success: false, error: 'Google email is not verified.' });
      return;
    }

    const email = String(payload.email).trim().toLowerCase();
    const googleId = String(payload.sub);
    const displayName = String(payload.name || email.split('@')[0]).trim();
    const pictureUrl = payload.picture ? String(payload.picture) : undefined;

    let user = await User.findOne({ $or: [{ googleId }, { email }] })
      .select('+passwordHash')
      .exec();

    if (!user) {
      const assignedRole = requestedRole === 'DRIVER' ? 'DRIVER' : 'PASSENGER';
      const baseUsername = email
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9_.]/g, '')
        .slice(0, 20) || 'user';
      const candidateUsername = `${baseUsername}_${Math.floor(100 + Math.random() * 900)}`;

      user = new User({
        name: displayName,
        username: candidateUsername,
        email,
        googleId,
        avatarUrl: pictureUrl,
        role: assignedRole,
        isEmailVerified: true,
        isPhoneVerified: false,
        isActive: true,
      });
      await user.save();
    } else {
      if (!user.isActive) {
        res.status(403).json({ success: false, error: 'User account is suspended or deactivated.' });
        return;
      }

      if (requestedRole && user.role !== requestedRole) {
        const expectedPortal =
          user.role === 'DRIVER' ? 'Driver Login' : user.role === 'ADMIN' ? 'Admin Portal' : 'Passenger Login';
        res.status(403).json({
          success: false,
          error: `This Google account is registered as a ${user.role}. Please use the ${expectedPortal}.`,
        });
        return;
      }

      let modified = false;
      if (!user.googleId) {
        user.googleId = googleId;
        modified = true;
      }
      if (!user.avatarUrl && pictureUrl) {
        user.avatarUrl = pictureUrl;
        modified = true;
      }
      if (!user.isEmailVerified) {
        user.isEmailVerified = true;
        modified = true;
      }
      if (modified) await user.save();
    }

    await issueAuthResponse(user, req, res);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Google sign-in failed.',
    });
  }
});

// ─── FORGOT PASSWORD / RESET PASSWORD (VIA BREVO EMAIL OTP) ──────────────────

const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
});

router.post('/email/forgot-password', otpRequestRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = ForgotPasswordRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid email address',
      });
      return;
    }

    const { email } = parseResult.data;
    const user = await User.findOne({ email }).exec();

    if (user && user.isActive) {
      const clientIp = req.ip || req.socket.remoteAddress;
      const otpResult = await OtpService.requestEmailOtp(email, user.name, clientIp);
      if (!otpResult.success) {
        res.status(429).json({ success: false, error: otpResult.message });
        return;
      }
    }

    res.status(200).json({
      success: true,
      message: `If an account exists for ${email}, a 6-digit password reset code has been sent.`,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error?.message || 'Failed to send password reset code.',
    });
  }
});

const ResetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  otp: z.string().length(6, 'Verification code must be 6 digits').regex(/^\d{6}$/, 'OTP must be numeric'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

router.post('/email/reset-password', otpVerifyRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = ResetPasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid password reset details',
      });
      return;
    }

    const { email, otp, newPassword } = parseResult.data;
    const verifyResult = await OtpService.verifyEmailOtp(email, otp);

    if (!verifyResult.valid) {
      res.status(400).json({
        success: false,
        error: verifyResult.error || 'Invalid or expired reset code.',
      });
      return;
    }

    const user = await User.findOne({ email }).select('+passwordHash').exec();
    if (!user) {
      res.status(404).json({ success: false, error: 'Account not found for this email.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ success: false, error: 'User account is suspended or deactivated.' });
      return;
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    if (!user.isEmailVerified) user.isEmailVerified = true;
    await user.save();

    await TokenService.revokeAllUserTokens(user._id.toString());

    res.status(200).json({
      success: true,
      message: 'Password reset successful. Please sign in with your new password.',
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to reset password.',
    });
  }
});

/**
 * POST /api/v1/auth/token/refresh
 * Rotates an existing refresh token and issues a new access token.
 */
router.post('/token/refresh', tokenRefreshRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = RefreshTokenSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid input data',
      });
      return;
    }

    const { refreshToken } = parseResult.data;

    try {
      const tokens = await TokenService.rotateRefreshToken(refreshToken, {
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip || req.socket.remoteAddress,
      });

      res.status(200).json({
        success: true,
        data: tokens,
      });
    } catch (err: any) {
      const isSecurityViolation = err.message.includes('Security violation');
      const statusCode = isSecurityViolation ? 403 : 401;

      res.status(statusCode).json({
        success: false,
        error: err.message,
      });
    }
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to refresh token.',
    });
  }
});

/**
 * POST /api/v1/auth/logout
 * Revokes the provided refresh token.
 */
router.post('/logout', async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = LogoutSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid input data',
      });
      return;
    }

    const { refreshToken } = parseResult.data;
    await TokenService.revokeRefreshToken(refreshToken);

    res.status(200).json({
      success: true,
      message: 'Successfully logged out.',
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to log out.',
    });
  }
});

/**
 * POST /api/v1/auth/logout-all
 * Revokes all sessions for the authenticated user.
 */
router.post('/logout-all', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    const count = await TokenService.revokeAllUserTokens(req.user.id);

    res.status(200).json({
      success: true,
      message: `All sessions successfully revoked (${count} sessions ended).`,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to revoke sessions.',
    });
  }
});

export default router;

