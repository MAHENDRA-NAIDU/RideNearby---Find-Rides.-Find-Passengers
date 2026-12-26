import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { IGeoPoint, isValidPointCoordinates } from '../types/geo';
import { config } from '../config';

export type WaitingPinStatus = 'ACTIVE' | 'CANCELLED' | 'EXPIRED';

export interface IWaitingPin {
  passengerId: Types.ObjectId;
  townId: Types.ObjectId;
  location: IGeoPoint;
  status: WaitingPinStatus;
  expiresAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IWaitingPinDocument extends IWaitingPin, Document {
  isExpired(): boolean;
  getRemainingSeconds(): number;
}

const WaitingPinSchema: Schema<IWaitingPinDocument> = new Schema(
  {
    passengerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Passenger reference (passengerId) is required'],
    },
    townId: {
      type: Schema.Types.ObjectId,
      ref: 'Town',
      required: [true, 'Town reference (townId) is required'],
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: [true, 'Location type must be Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: [true, 'Pin coordinates [longitude, latitude] are required'],
        validate: {
          validator: function (coords: [number, number]) {
            return isValidPointCoordinates(coords);
          },
          message: 'Invalid pin coordinates. Must be [longitude, latitude] with valid ranges.',
        },
      },
    },
    status: {
      type: String,
      enum: {
        values: ['ACTIVE', 'CANCELLED', 'EXPIRED'],
        message: '{VALUE} is not a valid waiting pin status',
      },
      default: 'ACTIVE',
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration time (expiresAt) is required'],
      default: function () {
        const ttlMs = (config.waitingPinTtlMinutes || 15) * 60 * 1000;
        return new Date(Date.now() + ttlMs);
      },
    },
  },
  {
    timestamps: true,
  }
);

// Method to determine freshness in application logic
WaitingPinSchema.methods.isExpired = function (): boolean {
  return this.status === 'EXPIRED' || (this.status === 'ACTIVE' && new Date() >= this.expiresAt);
};

WaitingPinSchema.methods.getRemainingSeconds = function (): number {
  if (this.isExpired()) return 0;
  return Math.max(0, Math.round((this.expiresAt.getTime() - Date.now()) / 1000));
};

// Indexes
// 1. 2dsphere index for finding waiting pins within a geographic radius
WaitingPinSchema.index({ location: '2dsphere' });

// 2. TTL index: automatically deleted by MongoDB after expiration
WaitingPinSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// 3. Partial unique index: A passenger can only have ONE ACTIVE pin at a time
WaitingPinSchema.index(
  { passengerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'ACTIVE' },
  }
);

// 4. Compound query index for town-based active pin discovery
WaitingPinSchema.index({ townId: 1, status: 1, expiresAt: 1 });

export const WaitingPin: Model<IWaitingPinDocument> = mongoose.model<IWaitingPinDocument>(
  'WaitingPin',
  WaitingPinSchema
);
