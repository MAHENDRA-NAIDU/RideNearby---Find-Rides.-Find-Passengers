import { Request, Response, NextFunction } from 'express';
import { TokenService } from '../services/tokenService';
import { User, UserRole } from '../models/User';
import { AuthUserDTO } from '../types/express';

/**
 * Middleware: Strictly requires a valid JWT Access Token.
 * Verifies signature, expiry, and that the user account is active.
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: 'Authentication required. Missing or malformed Authorization header.',
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      res.status(401).json({
        success: false,
        error: 'Authentication required. Bearer token missing.',
      });
      return;
    }

    let payload;
    try {
      payload = TokenService.verifyAccessToken(token);
    } catch (err: any) {
      const isExpired = err.name === 'TokenExpiredError';
      res.status(401).json({
        success: false,
        error: isExpired ? 'Access token expired.' : 'Invalid access token.',
      });
      return;
    }

    // Verify user still exists in database and is active
    const user = await User.findById(payload.sub).select('+passwordHash').exec();
    if (!user) {
      res.status(401).json({
        success: false,
        error: 'User account no longer exists.',
      });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        success: false,
        error: 'User account is suspended or deactivated.',
      });
      return;
    }

    req.user = {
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
      isActive: user.isActive,
    };

    next();
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Authentication failed due to an internal server error.',
    });
  }
}

/**
 * Middleware: Attaches user if valid token exists, otherwise proceeds as guest.
 */
export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      if (token) {
        const payload = TokenService.verifyAccessToken(token);
        const user = await User.findById(payload.sub).select('+passwordHash').exec();
        if (user && user.isActive) {
          req.user = {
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
            isActive: user.isActive,
          };
        }
      }
    }
  } catch {
    // Silently continue as unauthenticated guest
  }
  next();
}

/**
 * Middleware: Enforces Role-Based Access Control (RBAC).
 */
export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: `Access denied. Insufficient permissions for role '${req.user.role}'.`,
      });
      return;
    }

    next();
  };
}

/**
 * Middleware: Requires phone number to have been verified.
 */
export function requireVerifiedPhone(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required.',
    });
    return;
  }

  if (!req.user.isPhoneVerified) {
    res.status(403).json({
      success: false,
      error: 'Access denied. Phone number verification required.',
    });
    return;
  }

  next();
}

/**
 * Middleware: Requires either verified phone number or verified email address.
 */
export function requireVerifiedIdentity(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required.',
    });
    return;
  }

  if (!req.user.isPhoneVerified && !req.user.isEmailVerified) {
    res.status(403).json({
      success: false,
      error: 'Access denied. Phone or email verification required.',
    });
    return;
  }

  next();
}

