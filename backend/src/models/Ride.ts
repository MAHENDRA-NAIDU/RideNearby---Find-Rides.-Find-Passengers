import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type RideStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'ARRIVED'
  | 'IN_TRANSIT'
  | 'COMPLETED'
  | 'CANCELLED';

export interface IRidePoint {
  address: string;
  coordinates: [number, number]; // [lng, lat]
}

export interface IRide {
  rideId: string;
  townId?: Types.ObjectId | null;
  passengerUserId: Types.ObjectId;
  passengerName: string;
  passengerPhone?: string;
  targetDriverId?: Types.ObjectId | null;
  acceptedDriverUserId?: Types.ObjectId | null;
  driverName?: string;
  driverPhone?: string;
  driverPhoto?: string;
  driverRoute?: string;
  vehicleType?: string;
  vehicleReg?: string;
  pickup: IRidePoint;
  dropoff: IRidePoint;
  distanceKm?: number;
  fareType?: string;
  startOtp?: string;
  cancelReason?: string;
  rating?: number;
  review?: string;
  status: RideStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IRideDocument extends IRide, Document {}

const RidePointSchema = new Schema<IRidePoint>(
  {
    address: { type: String, required: true, trim: true, maxlength: 300 },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (v: number[]) => Array.isArray(v) && v.length === 2,
        message: 'Coordinates must be [longitude, latitude]',
      },
    },
  },
  { _id: false }
);

const RideSchema: Schema<IRideDocument> = new Schema(
  {
    rideId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    townId: {
      type: Schema.Types.ObjectId,
      ref: 'Town',
      default: null,
      index: true,
    },
    passengerUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    passengerName: {
      type: String,
      required: true,
      trim: true,
    },
    passengerPhone: {
      type: String,
      trim: true,
    },
    targetDriverId: {
      type: Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
      index: true,
    },
    acceptedDriverUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    driverName: { type: String, trim: true },
    driverPhone: { type: String, trim: true },
    driverPhoto: { type: String, trim: true },
    driverRoute: { type: String, trim: true },
    vehicleType: { type: String, trim: true },
    vehicleReg: { type: String, trim: true },
    pickup: { type: RidePointSchema, required: true },
    dropoff: { type: RidePointSchema, required: true },
    distanceKm: { type: Number, min: 0 },
    fareType: { type: String, default: 'DIRECT_METER_OR_STANDARD' },
    startOtp: { type: String, trim: true },
    cancelReason: { type: String, trim: true, maxlength: 300 },
    rating: { type: Number, min: 1, max: 5 },
    review: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ['REQUESTED', 'ACCEPTED', 'DECLINED', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'],
      default: 'REQUESTED',
      index: true,
    },
  },
  { timestamps: true }
);

RideSchema.index({ passengerUserId: 1, createdAt: -1 });
RideSchema.index({ acceptedDriverUserId: 1, createdAt: -1 });

export const Ride: Model<IRideDocument> = mongoose.model<IRideDocument>('Ride', RideSchema);
