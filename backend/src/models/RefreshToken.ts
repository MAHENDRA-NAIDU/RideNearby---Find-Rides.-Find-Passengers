import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export interface IRefreshToken {
  userId: Types.ObjectId;
  tokenHash: string; // SHA-256 hash of the random token
  familyId: string; // Grouping ID for rotation & reuse detection
  isRevoked: boolean;
  replacedByTokenHash?: string | null;
  expiresAt: Date;
  userAgent?: string;
  ipAddress?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IRefreshTokenDocument extends IRefreshToken, Document {}

const RefreshTokenSchema: Schema<IRefreshTokenDocument> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference (userId) is required'],
      index: true,
    },
    tokenHash: {
      type: String,
      required: [true, 'Token hash is required'],
      unique: true,
    },
    familyId: {
      type: String,
      required: [true, 'Family ID is required'],
      index: true,
    },
    isRevoked: {
      type: Boolean,
      default: false,
      index: true,
    },
    replacedByTokenHash: {
      type: String,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration time is required'],
    },
    userAgent: {
      type: String,
      trim: true,
    },
    ipAddress: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
// 1. TTL index: deletes expired tokens automatically
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// 2. Compound index for fast family & user lookups
RefreshTokenSchema.index({ userId: 1, isRevoked: 1 });
RefreshTokenSchema.index({ familyId: 1, isRevoked: 1 });

export const RefreshToken: Model<IRefreshTokenDocument> = mongoose.model<IRefreshTokenDocument>(
  'RefreshToken',
  RefreshTokenSchema
);
