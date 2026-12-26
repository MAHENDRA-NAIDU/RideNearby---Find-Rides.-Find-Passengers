import mongoose, { Schema, Document, Model } from 'mongoose';
import { normalizePhoneNumber } from '../types/geo';

export interface IOtpRecord {
  phoneNumber?: string;
  email?: string;
  hashedOtp: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  isUsed: boolean;
  ipAddress?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IOtpRecordDocument extends IOtpRecord, Document {}

const OtpRecordSchema: Schema<IOtpRecordDocument> = new Schema(
  {
    phoneNumber: {
      type: String,
      trim: true,
      set: (v: string | undefined) => (v ? normalizePhoneNumber(v) : undefined),
      index: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      index: true,
    },
    hashedOtp: {
      type: String,
      required: [true, 'Hashed OTP is required'],
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxAttempts: {
      type: Number,
      default: 3,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    isUsed: {
      type: Boolean,
      default: false,
      index: true,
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
// 1. Compound indexes for querying active unexpired OTP by phone number or email
OtpRecordSchema.index({ phoneNumber: 1, isUsed: 1, expiresAt: 1 });
OtpRecordSchema.index({ email: 1, isUsed: 1, expiresAt: 1 });

// 2. TTL index: automatically deletes document after expiresAt passes
OtpRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpRecord: Model<IOtpRecordDocument> = mongoose.model<IOtpRecordDocument>(
  'OtpRecord',
  OtpRecordSchema
);

