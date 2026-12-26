import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { IGeoPoint, isValidPointCoordinates } from '../types/geo';
import { config } from '../config';

export type LocationStatus = 'FRESH' | 'STALE' | 'OFFLINE';

export interface IBreadcrumb {
  location: IGeoPoint;
  recordedAt: Date;
}

export interface IVehicleLocation {
  vehicleId: Types.ObjectId;
  driverId: Types.ObjectId;
  townId: Types.ObjectId;
  location: IGeoPoint;
  heading: number; // 0 - 360 degrees
  speed: number; // km/h
  recordedAt: Date;
  isOnline: boolean;
  recentBreadcrumbs: IBreadcrumb[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IVehicleLocationDocument extends IVehicleLocation, Document {
  isFresh(thresholdMinutes?: number): boolean;
  getLocationStatus(freshnessMinutes?: number, staleMinutes?: number): LocationStatus;
}

const BreadcrumbSchema = new Schema(
  {
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const VehicleLocationSchema: Schema<IVehicleLocationDocument> = new Schema(
  {
    vehicleId: {
      type: Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: [true, 'Vehicle reference (vehicleId) is required'],
      unique: true, // Guarantees 1 current location document per vehicle (bounded growth)
    },
    driverId: {
      type: Schema.Types.ObjectId,
      ref: 'Driver',
      required: [true, 'Driver reference (driverId) is required'],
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
        required: [true, 'Location coordinates [longitude, latitude] are required'],
        validate: {
          validator: function (coords: [number, number]) {
            return isValidPointCoordinates(coords);
          },
          message: 'Invalid coordinates. Must be [longitude, latitude] with valid ranges.',
        },
      },
    },
    heading: {
      type: Number,
      min: [0, 'Heading cannot be negative'],
      max: [360, 'Heading cannot exceed 360 degrees'],
      default: 0,
    },
    speed: {
      type: Number,
      min: [0, 'Speed cannot be negative'],
      default: 0,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    isOnline: {
      type: Boolean,
      default: true,
      index: true,
    },
    recentBreadcrumbs: {
      type: [BreadcrumbSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Location status & Freshness helper methods
VehicleLocationSchema.methods.getLocationStatus = function (
  freshnessMinutes?: number,
  staleMinutes?: number
): LocationStatus {
  if (!this.isOnline) return 'OFFLINE';
  const freshMin = freshnessMinutes ?? config.locationFreshnessMinutes ?? 2;
  const staleMin = staleMinutes ?? config.staleLocationMinutes ?? 10;
  const now = Date.now();
  const ageMs = now - this.recordedAt.getTime();
  if (ageMs <= freshMin * 60 * 1000) return 'FRESH';
  if (ageMs <= staleMin * 60 * 1000) return 'STALE';
  return 'OFFLINE';
};

VehicleLocationSchema.methods.isFresh = function (thresholdMinutes?: number): boolean {
  return this.getLocationStatus(thresholdMinutes) === 'FRESH';
};

// Indexes
// 1. Geospatial index for nearby vehicle discovery
VehicleLocationSchema.index({ location: '2dsphere' });

// 2. Compound query index for town-level live vehicle queries filtered by online status and freshness
VehicleLocationSchema.index({ townId: 1, isOnline: 1, recordedAt: -1 });

// 3. Driver index for driver status checks
VehicleLocationSchema.index({ driverId: 1 });

export const VehicleLocation: Model<IVehicleLocationDocument> = mongoose.model<IVehicleLocationDocument>(
  'VehicleLocation',
  VehicleLocationSchema
);
