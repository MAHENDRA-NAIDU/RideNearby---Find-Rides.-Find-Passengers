import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { IGeoLineString, isValidPointCoordinates } from '../types/geo';

export interface IRoute {
  townId: Types.ObjectId;
  name: string;
  geometry: IGeoLineString;
  directions: string[];
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IRouteDocument extends IRoute, Document {}

const RouteSchema: Schema<IRouteDocument> = new Schema(
  {
    townId: {
      type: Schema.Types.ObjectId,
      ref: 'Town',
      required: [true, 'Town reference (townId) is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Route name is required'],
      trim: true,
      minlength: [2, 'Route name must be at least 2 characters'],
      maxlength: [150, 'Route name cannot exceed 150 characters'],
    },
    geometry: {
      type: {
        type: String,
        enum: ['LineString'],
        required: [true, 'Route geometry type must be LineString'],
        default: 'LineString',
      },
      coordinates: {
        type: [[Number]],
        required: [true, 'Route coordinates are required'],
        validate: {
          validator: function (coords: [number, number][]) {
            if (!Array.isArray(coords) || coords.length < 2) return false;
            return coords.every((point) => isValidPointCoordinates(point));
          },
          message: 'Route coordinates must contain at least 2 valid [longitude, latitude] points.',
        },
      },
    },
    directions: {
      type: [String],
      default: ['OUTBOUND', 'INBOUND'],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
RouteSchema.index({ townId: 1, name: 1 }, { unique: true });
RouteSchema.index({ geometry: '2dsphere' });

export const Route: Model<IRouteDocument> = mongoose.model<IRouteDocument>('Route', RouteSchema);

