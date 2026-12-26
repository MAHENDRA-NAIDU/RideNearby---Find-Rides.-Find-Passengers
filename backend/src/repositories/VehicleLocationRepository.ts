import { Types } from 'mongoose';
import { VehicleLocation, IVehicleLocation, IVehicleLocationDocument, LocationStatus } from '../models/VehicleLocation';
import { IGeoPoint } from '../types/geo';
import { config } from '../config';

export interface VehicleLocationDTO {
  id: string;
  vehicleId: string;
  driverId: string;
  townId: string;
  location: IGeoPoint;
  heading: number;
  speed: number;
  recordedAt: Date;
  isOnline: boolean;
  isFresh: boolean;
  locationStatus: LocationStatus;
  recentBreadcrumbs: Array<{
    location: IGeoPoint;
    recordedAt: Date;
  }>;
  createdAt?: Date;
  updatedAt?: Date;
}

export class VehicleLocationRepository {
  static toDTO(doc: IVehicleLocationDocument, freshnessMinutes?: number): VehicleLocationDTO {
    return {
      id: doc._id.toString(),
      vehicleId: doc.vehicleId.toString(),
      driverId: doc.driverId.toString(),
      townId: doc.townId.toString(),
      location: doc.location,
      heading: doc.heading,
      speed: doc.speed,
      recordedAt: doc.recordedAt,
      isOnline: doc.isOnline ?? true,
      isFresh: doc.isFresh(freshnessMinutes),
      locationStatus: doc.getLocationStatus ? doc.getLocationStatus(freshnessMinutes) : 'OFFLINE',
      recentBreadcrumbs: doc.recentBreadcrumbs || [],
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  /**
   * Upserts the single current location for a vehicle.
   * Maintains a bounded historical breadcrumb trail (max 10 recent pings).
   */
  static async updateCurrentLocation(data: {
    vehicleId: string | Types.ObjectId;
    driverId: string | Types.ObjectId;
    townId: string | Types.ObjectId;
    coordinates: [number, number]; // [lng, lat]
    heading?: number;
    speed?: number;
    recordedAt?: Date;
  }): Promise<VehicleLocationDTO> {
    const vehicleObjId = new Types.ObjectId(data.vehicleId);
    const driverObjId = new Types.ObjectId(data.driverId);
    const townObjId = new Types.ObjectId(data.townId);
    const recordTimestamp = data.recordedAt || new Date();

    const newLocationPoint: IGeoPoint = {
      type: 'Point',
      coordinates: data.coordinates,
    };

    const updated = await VehicleLocation.findOneAndUpdate(
      { vehicleId: vehicleObjId },
      {
        $set: {
          driverId: driverObjId,
          townId: townObjId,
          location: newLocationPoint,
          heading: data.heading ?? 0,
          speed: data.speed ?? 0,
          recordedAt: recordTimestamp,
          isOnline: true,
        },
        $push: {
          recentBreadcrumbs: {
            $each: [{ location: newLocationPoint, recordedAt: recordTimestamp }],
            $slice: -10, // Keep only the 10 most recent GPS breadcrumbs
          },
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).exec();

    return this.toDTO(updated);
  }

  /**
   * Marks a vehicle as offline (e.g. when duty ends).
   */
  static async setVehicleOffline(vehicleId: string | Types.ObjectId): Promise<void> {
    await VehicleLocation.updateOne(
      { vehicleId: new Types.ObjectId(vehicleId) },
      { $set: { isOnline: false } }
    ).exec();
  }

  /**
   * Retrieves active vehicles in a town that meet the freshness criteria.
   */
  static async findActiveInTown(townId: string, freshnessMinutes?: number): Promise<VehicleLocationDTO[]> {
    const minutes = freshnessMinutes ?? config.locationFreshnessMinutes ?? 1440;
    const cutoff = new Date(Date.now() - minutes * 60 * 1000);

    const docs = await VehicleLocation.find({
      townId: new Types.ObjectId(townId),
      isOnline: true,
      recordedAt: { $gte: cutoff },
    })
      .sort({ recordedAt: -1 })
      .exec();

    return docs.map((d) => this.toDTO(d, minutes));
  }

  /**
   * Finds nearby active vehicles within a geographic distance (in meters).
   */
  static async findNearbyActiveVehicles(
    townId: string,
    lng: number,
    lat: number,
    maxDistanceMeters: number = 5000,
    freshnessMinutes?: number
  ): Promise<VehicleLocationDTO[]> {
    const minutes = freshnessMinutes ?? config.locationFreshnessMinutes ?? 1440;
    const cutoff = new Date(Date.now() - minutes * 60 * 1000);

    const docs = await VehicleLocation.find({
      townId: new Types.ObjectId(townId),
      isOnline: true,
      recordedAt: { $gte: cutoff },
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          $maxDistance: maxDistanceMeters,
        },
      },
    }).exec();

    return docs.map((d) => this.toDTO(d, minutes));
  }

  /**
   * Retrieves a vehicle's latest tracked location.
   */
  static async findByVehicleId(vehicleId: string): Promise<VehicleLocationDTO | null> {
    const doc = await VehicleLocation.findOne({
      vehicleId: new Types.ObjectId(vehicleId),
    }).exec();

    return doc ? this.toDTO(doc) : null;
  }
}

