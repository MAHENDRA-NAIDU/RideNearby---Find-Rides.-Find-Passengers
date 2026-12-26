import mongoose, { Schema, Document, Model } from 'mongoose';
import { IGeoPoint, IGeoBoundary, isValidPointCoordinates } from '../types/geo';

export interface ITown {
  name: string;
  state: string;
  country: string;
  center: IGeoPoint;
  boundary?: IGeoBoundary;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ITownDocument extends ITown, Document {}

const BoundarySchema = new Schema(
  {
    type: {
      type: String,
      enum: ['Polygon', 'MultiPolygon'],
      required: true,
    },
    coordinates: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  { _id: false }
);

const TownSchema: Schema<ITownDocument> = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Town name is required'],
      trim: true,
      minlength: [2, 'Town name must be at least 2 characters long'],
      maxlength: [100, 'Town name cannot exceed 100 characters'],
    },
    state: {
      type: String,
      required: [true, 'State name is required'],
      trim: true,
      maxlength: [100, 'State name cannot exceed 100 characters'],
    },
    country: {
      type: String,
      required: [true, 'Country name is required'],
      default: 'India',
      trim: true,
    },
    center: {
      type: {
        type: String,
        enum: ['Point'],
        required: [true, 'Center GeoJSON type must be Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: [true, 'Center coordinates [longitude, latitude] are required'],
        validate: {
          validator: function (coords: [number, number]) {
            return isValidPointCoordinates(coords);
          },
          message: 'Invalid center coordinates. Must be [longitude, latitude] with valid ranges.',
        },
      },
    },
    boundary: {
      type: BoundarySchema,
      default: undefined,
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

// Indexes
TownSchema.index({ name: 1, state: 1 }, { unique: true });
TownSchema.index({ center: '2dsphere' });
TownSchema.index({ boundary: '2dsphere' }, { sparse: true });

export const Town: Model<ITownDocument> = mongoose.model<ITownDocument>('Town', TownSchema);
