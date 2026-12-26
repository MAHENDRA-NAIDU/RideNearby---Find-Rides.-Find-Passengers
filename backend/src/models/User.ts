import mongoose, { Schema, Document, Model } from 'mongoose';
import { normalizePhoneNumber } from '../types/geo';

export type UserRole = 'PASSENGER' | 'DRIVER' | 'ADMIN';

export interface IUser {
  name: string;
  username?: string;
  email?: string;
  passwordHash?: string;
  googleId?: string;
  avatarUrl?: string;
  phoneNumber?: string;
  role: UserRole;
  isPhoneVerified: boolean;
  isEmailVerified: boolean;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IUserDocument extends IUser, Document {}

const UserSchema: Schema<IUserDocument> = new Schema(
  {
    name: {
      type: String,
      required: [true, 'User name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    username: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
      minlength: [3, 'Username must be at least 3 characters long'],
      maxlength: [30, 'Username cannot exceed 30 characters'],
      validate: {
        validator: function (v: string) {
          if (!v) return true;
          return /^[a-z0-9_.]+$/.test(v);
        },
        message: 'Username can only contain lowercase letters, numbers, underscores, and dots.',
      },
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
      validate: {
        validator: function (v: string) {
          if (!v) return true;
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        },
        message: 'Invalid email address format.',
      },
    },
    passwordHash: {
      type: String,
      select: false,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    avatarUrl: {
      type: String,
      trim: true,
    },
    phoneNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      set: (v: string | undefined) => (v ? normalizePhoneNumber(v) : undefined),
      validate: {
        validator: function (v: string) {
          if (!v) return true;
          return /^\+?[1-9]\d{9,14}$/.test(v);
        },
        message: 'Invalid phone number format. Provide a valid 10-15 digit mobile number.',
      },
    },
    role: {
      type: String,
      enum: {
        values: ['PASSENGER', 'DRIVER', 'ADMIN'],
        message: '{VALUE} is not a valid user role',
      },
      default: 'PASSENGER',
      index: true,
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export const User: Model<IUserDocument> = mongoose.model<IUserDocument>('User', UserSchema);
