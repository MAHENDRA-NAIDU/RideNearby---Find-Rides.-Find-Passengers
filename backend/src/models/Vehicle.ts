import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { normalizeRegistrationNumber } from '../types/geo';

export type VehicleType = 'AUTO_RICKSHAW' | 'TAXI' | 'CAB' | 'BIKE' | 'MINIBUS' | 'OTHER';
export type VehicleVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface IVehicle {
  driverId: Types.ObjectId;
  vehicleType: VehicleType;
  registrationNumber: string;
  capacity?: number;
  rcPhotoUrl?: string | null;
  vehiclePhotoUrl?: string | null;
  verificationStatus: VehicleVerificationStatus;
  isActive: boolean;
  verifiedBy?: Types.ObjectId | null;
  verifiedAt?: Date | null;
  reviewNotes?: string | null;
  rejectionReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IVehicleDocument extends IVehicle, Document {}

const VehicleSchema: Schema<IVehicleDocument> = new Schema(
  {
    driverId: {
      type: Schema.Types.ObjectId,
      ref: 'Driver',
      required: [true, 'Driver reference (driverId) is required'],
    },
    vehicleType: {
      type: String,
      enum: {
        values: ['AUTO_RICKSHAW', 'TAXI', 'CAB', 'BIKE', 'MINIBUS', 'OTHER'],
        message: '{VALUE} is not a supported vehicle type',
      },
      default: 'AUTO_RICKSHAW',
    },
    registrationNumber: {
      type: String,
      required: [true, 'Registration number is required'],
      unique: true,
      trim: true,
      set: normalizeRegistrationNumber,
      validate: {
        validator: function (v: string) {
          return /^[A-Z0-9]{5,15}$/.test(v);
        },
        message: 'Invalid vehicle registration format. Must be 5 to 15 alphanumeric characters.',
      },
    },
    capacity: {
      type: Number,
      min: [1, 'Capacity must be at least 1'],
      max: [50, 'Capacity cannot exceed 50'],
      default: 3,
    },
    rcPhotoUrl: {
      type: String,
      default: null,
    },
    vehiclePhotoUrl: {
      type: String,
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: {
        values: ['PENDING', 'VERIFIED', 'REJECTED'],
        message: '{VALUE} is not a valid verification status',
      },
      default: 'PENDING',
    },
    isActive: {
      type: Boolean,
      default: true,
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

// Indexes
VehicleSchema.index({ driverId: 1, isActive: 1 });

export const Vehicle: Model<IVehicleDocument> = mongoose.model<IVehicleDocument>('Vehicle', VehicleSchema);
