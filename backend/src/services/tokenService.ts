import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { RefreshToken, IRefreshTokenDocument } from '../models/RefreshToken';
import { User, IUserDocument } from '../models/User';
import { config } from '../config';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  isPhoneVerified: boolean;
  iat?: number;
  exp?: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export class TokenService {
  /**
   * Hashes a raw refresh token using SHA-256.
   */
  static hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  /**
   * Generates a short-lived signed JWT access token.
   */
  static generateAccessToken(user: { _id: Types.ObjectId | string; role: string; isPhoneVerified: boolean }): string {
    const payload: AccessTokenPayload = {
      sub: user._id.toString(),
      role: user.role,
      isPhoneVerified: user.isPhoneVerified,
    };

    return jwt.sign(payload, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn as any,
      algorithm: 'HS256',
    });
  }

  /**
   * Verifies and decodes an access token.
   */
  static verifyAccessToken(token: string): AccessTokenPayload {
    return jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
    }) as AccessTokenPayload;
  }

  /**
   * Issues a cryptographically secure refresh token and records its hash.
   */
  static async generateRefreshToken(
    userId: string | Types.ObjectId,
    familyId?: string,
    metadata?: { userAgent?: string; ipAddress?: string }
  ): Promise<{ rawToken: string; expiresAt: Date; familyId: string }> {
    const rawToken = crypto.randomBytes(40).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const resolvedFamilyId = familyId || crypto.randomUUID();

    const expiresAt = new Date(Date.now() + config.refreshTokenExpiryDays * 24 * 60 * 60 * 1000);

    const doc = new RefreshToken({
      userId: new Types.ObjectId(userId),
      tokenHash,
      familyId: resolvedFamilyId,
      isRevoked: false,
      expiresAt,
      userAgent: metadata?.userAgent,
      ipAddress: metadata?.ipAddress,
    });

    await doc.save();

    return { rawToken, expiresAt, familyId: resolvedFamilyId };
  }

  /**
   * Rotates a refresh token with automatic reuse detection.
   */
  static async rotateRefreshToken(
    rawRefreshToken: string,
    metadata?: { userAgent?: string; ipAddress?: string }
  ): Promise<TokenPair> {
    const tokenHash = this.hashToken(rawRefreshToken);
    const existingToken = await RefreshToken.findOne({ tokenHash }).exec();

    if (!existingToken) {
      throw new Error('Invalid or unrecognized refresh token.');
    }

    // Reuse detection: If a revoked token is presented, revoke the entire family session
    if (existingToken.isRevoked || existingToken.replacedByTokenHash) {
      await RefreshToken.updateMany(
        { familyId: existingToken.familyId },
        { $set: { isRevoked: true } }
      ).exec();

      throw new Error('Security violation: Refresh token reuse detected. All sessions revoked.');
    }

    // Expiry check
    if (existingToken.expiresAt <= new Date()) {
      existingToken.isRevoked = true;
      await existingToken.save();
      throw new Error('Refresh token has expired. Please log in again.');
    }

    // Verify user account is still active
    const user = await User.findById(existingToken.userId).exec();
    if (!user || !user.isActive) {
      throw new Error('User account is inactive or no longer exists.');
    }

    // Generate new rotated refresh token
    const newRawToken = crypto.randomBytes(40).toString('hex');
    const newTokenHash = this.hashToken(newRawToken);
    const newExpiresAt = new Date(Date.now() + config.refreshTokenExpiryDays * 24 * 60 * 60 * 1000);

    // Mark old token revoked and record replacement
    existingToken.isRevoked = true;
    existingToken.replacedByTokenHash = newTokenHash;
    await existingToken.save();

    // Save new token in the same session family
    const newTokenDoc = new RefreshToken({
      userId: user._id,
      tokenHash: newTokenHash,
      familyId: existingToken.familyId,
      isRevoked: false,
      expiresAt: newExpiresAt,
      userAgent: metadata?.userAgent,
      ipAddress: metadata?.ipAddress,
    });
    await newTokenDoc.save();

    // Issue new access token
    const newAccessToken = this.generateAccessToken(user);

    return {
      accessToken: newAccessToken,
      refreshToken: newRawToken,
      expiresIn: config.jwtExpiresIn,
    };
  }

  /**
   * Revokes a single refresh token (Logout).
   */
  static async revokeRefreshToken(rawToken: string): Promise<boolean> {
    const tokenHash = this.hashToken(rawToken);
    const result = await RefreshToken.updateOne(
      { tokenHash },
      { $set: { isRevoked: true } }
    ).exec();
    return result.modifiedCount > 0;
  }

  /**
   * Revokes all active refresh tokens for a user (Logout all sessions).
   */
  static async revokeAllUserTokens(userId: string | Types.ObjectId): Promise<number> {
    const result = await RefreshToken.updateMany(
      {
        userId: new Types.ObjectId(userId),
        isRevoked: false,
      },
      {
        $set: { isRevoked: true },
      }
    ).exec();

    return result.modifiedCount;
  }
}
