import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type DriverVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';
export type DriverDutyStatus = 'OFF_DUTY' | 'ON_DUTY';
export type DriverDirection = 'OUTBOUND' | 'INBOUND' | 'ROUND' | 'NONE';

export interface IDriver {
  userId: Types.ObjectId;
  verificationStatus: DriverVerificationStatus;
  dutyStatus: DriverDutyStatus;
  selectedRouteId?: Types.ObjectId | null;
  selectedDirection?: DriverDirection;
  activeVehicleId?: Types.ObjectId | null;
  dutyStartedAt?: Date | null;
  licenseNumber?: string | null;
  licenseFrontUrl?: string | null;
  licenseBackUrl?: string | null;
  selfieUrl?: string | null;
  verifiedBy?: Types.ObjectId | null;
  verifiedAt?: Date | null;
  reviewNotes?: string | null;
  rejectionReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IDriverDocument extends IDriver, Document {}

const DriverSchema: Schema<IDriverDocument> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference (userId) is required'],
      unique: true, // One driver profile per user account
    },
    verificationStatus: {
      type: String,
      enum: {
        values: ['PENDING', 'VERIFIED', 'REJECTED'],
        message: '{VALUE} is not a valid verification status',
      },
      default: 'PENDING',
    },
    dutyStatus: {
      type: String,
      enum: {
        values: ['OFF_DUTY', 'ON_DUTY'],
        message: '{VALUE} is not a valid duty status',
      },
      default: 'OFF_DUTY',
    },
    selectedRouteId: {
      type: Schema.Types.ObjectId,
      ref: 'Route',
      default: null,
    },
    selectedDirection: {
      type: String,
      enum: ['OUTBOUND', 'INBOUND', 'ROUND', 'NONE'],
      default: 'NONE',
    },
    activeVehicleId: {
      type: Schema.Types.ObjectId,
      ref: 'Vehicle',
      default: null,
    },
    dutyStartedAt: {
      type: Date,
      default: null,
    },
    licenseNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },
    licenseFrontUrl: {
      type: String,
      default: null,
    },
    licenseBackUrl: {
      type: String,
      default: null,
    },
    selfieUrl: {
      type: String,
      default: null,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    reviewNotes: {
      type: String,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for querying active on-duty drivers
DriverSchema.index({ dutyStatus: 1, verificationStatus: 1 });

export const Driver: Model<IDriverDocument> = mongoose.model<IDriverDocument>('Driver', DriverSchema);
