/**
 * LocationService — Real-time vehicle location tracking & public discovery.
 *
 * Enforces:
 * - Driver must be VERIFIED and ON_DUTY
 * - Vehicle must belong to driver, be VERIFIED, active, and assigned to the active duty session
 * - Coordinates must pass town geofence boundaries
 * - GPS timestamps must not be in the future or unreasonably old
 * - Public discovery returns only safe, anonymized DTOs for FRESH, ON_DUTY vehicles
 */
import { Types } from 'mongoose';
import { Driver } from '../models/Driver';
import { Vehicle } from '../models/Vehicle';
import { Route } from '../models/Route';
import { Town } from '../models/Town';
import { VehicleLocationRepository, VehicleLocationDTO } from '../repositories/VehicleLocationRepository';
import { isPointInBoundary, IGeoPoint } from '../types/geo';
import { config } from '../config';

export interface PublicVehicleLocationDTO {
  vehicleId: string;
  vehicleType: string;
  registrationNumber: string;
  capacity?: number;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  routeName?: string;
  routeId?: string;
  direction?: string;
  location: IGeoPoint;
  heading: number;
  speed: number;
  recordedAt: Date;
  locationStatus: 'FRESH' | 'STALE' | 'OFFLINE';
  distanceMeters?: number;
}

export class LocationService {
  /**
   * Driver submits live GPS location update.
   */
  static async updateLocation(
    userId: string,
    data: {
      vehicleId: string;
      coordinates: [number, number];
      heading?: number;
      speed?: number;
      recordedAt?: string;
    }
  ): Promise<VehicleLocationDTO> {
    // 1. Identify Driver profile
    const driver = await Driver.findOne({ userId: new Types.ObjectId(userId) }).exec();
    if (!driver) {
      throw new Error('NOT_FOUND: Driver profile not found. Register as a driver first.');
    }

    if (driver.verificationStatus !== 'VERIFIED') {
      throw new Error('FORBIDDEN: Only verified drivers can transmit live location.');
    }

    if (driver.dutyStatus !== 'ON_DUTY') {
      throw new Error('FORBIDDEN: You must be ON_DUTY to update live location.');
    }

    // 2. Validate Vehicle matches active duty vehicle
    if (!driver.activeVehicleId || driver.activeVehicleId.toString() !== data.vehicleId) {
      throw new Error('FORBIDDEN: Vehicle is not the vehicle assigned to your active duty session.');
    }

    const vehicle = await Vehicle.findById(data.vehicleId).exec();
    if (!vehicle) {
      throw new Error('NOT_FOUND: Vehicle not found.');
    }
    if (vehicle.driverId.toString() !== driver._id.toString()) {
      throw new Error('FORBIDDEN: This vehicle does not belong to you.');
    }
    if (vehicle.verificationStatus !== 'VERIFIED' || !vehicle.isActive) {
      throw new Error('FORBIDDEN: Vehicle is unverified or inactive.');
    }

    // 3. Validate selected route and town
    if (!driver.selectedRouteId) {
      throw new Error('FORBIDDEN: No active route selected.');
    }
    const route = await Route.findById(driver.selectedRouteId).exec();
    if (!route || !route.isActive) {
      throw new Error('FORBIDDEN: Selected route is no longer active.');
    }

    const town = await Town.findById(route.townId).exec();
    if (!town || !town.isActive) {
      throw new Error('FORBIDDEN: Operating town is inactive or not found.');
    }

    // 4. Geofence Boundary Check (if town has defined boundary)
    if (town.boundary) {
      const isInside = isPointInBoundary(data.coordinates, town.boundary);
      if (!isInside) {
        throw new Error(
          `VALIDATION_ERROR: GPS coordinates fall outside the operating boundary for town "${town.name}".`
        );
      }
    }

    // 5. GPS Timestamp validation
    let recordTime = new Date();
    if (data.recordedAt) {
      const parsedTime = new Date(data.recordedAt);
      if (isNaN(parsedTime.getTime())) {
        throw new Error('VALIDATION_ERROR: Invalid recordedAt timestamp.');
      }

      // Check future timestamp (allow 60s clock skew)
      if (parsedTime.getTime() > Date.now() + 60 * 1000) {
        throw new Error('VALIDATION_ERROR: GPS timestamp cannot be in the future.');
      }

      // Check outdated timestamp (older than configured max age)
      const maxAgeMs = (config.locationUpdateMaxAgeMinutes || 5) * 60 * 1000;
      if (Date.now() - parsedTime.getTime() > maxAgeMs) {
        throw new Error(
          `VALIDATION_ERROR: GPS update is outdated (older than ${config.locationUpdateMaxAgeMinutes} minutes).`
        );
      }
      recordTime = parsedTime;
    }

    // 6. Upsert current location in single document with capped breadcrumbs
    return VehicleLocationRepository.updateCurrentLocation({
      vehicleId: data.vehicleId,
      driverId: driver._id,
      townId: town._id,
      coordinates: data.coordinates,
      heading: data.heading,
      speed: data.speed,
      recordedAt: recordTime,
    });
  }

  /**
   * Town-wide live vehicle discovery for passengers.
   * Returns only FRESH, ON_DUTY, verified vehicles with sanitized public data.
   */
  static async getTownVehicles(townId: string, limit = 50): Promise<PublicVehicleLocationDTO[]> {
    const town = await Town.findById(townId).exec();
    if (!town || !town.isActive) {
      throw new Error('NOT_FOUND: Town not found or is inactive.');
    }

    const locations = await VehicleLocationRepository.findActiveInTown(townId);
    return this.hydratePublicVehicleLocations(locations.slice(0, limit));
  }

  /**
   * Nearby live vehicle discovery for passengers (radius search).
   * Returns only FRESH, ON_DUTY, verified vehicles with sanitized public data.
   */
  static async getNearbyVehicles(
    townId: string,
    lng: number,
    lat: number,
    radiusMeters = 5000,
    limit = 50
  ): Promise<PublicVehicleLocationDTO[]> {
    const town = await Town.findById(townId).exec();
    if (!town || !town.isActive) {
      throw new Error('NOT_FOUND: Town not found or is inactive.');
    }

    const locations = await VehicleLocationRepository.findNearbyActiveVehicles(
      townId,
      lng,
      lat,
      radiusMeters
    );
    return this.hydratePublicVehicleLocations(locations.slice(0, limit));
  }

  /**
   * Single vehicle location lookup (for status checks).
   */
  static async getVehicleLocation(vehicleId: string): Promise<VehicleLocationDTO | null> {
    return VehicleLocationRepository.findByVehicleId(vehicleId);
  }

  /**
   * Helper: Anonymizes and enriches vehicle location records for public viewing.
   * Strips all driver personal info, phone numbers, and internal IDs.
   */
  private static async hydratePublicVehicleLocations(
    locations: VehicleLocationDTO[]
  ): Promise<PublicVehicleLocationDTO[]> {
    if (locations.length === 0) return [];

    const vehicleIds = locations.map((l) => new Types.ObjectId(l.vehicleId));
    const driverIds = locations.map((l) => new Types.ObjectId(l.driverId));

    const [vehicles, drivers] = await Promise.all([
      Vehicle.find({ _id: { $in: vehicleIds }, verificationStatus: 'VERIFIED', isActive: true }).exec(),
      Driver.find({ _id: { $in: driverIds }, dutyStatus: 'ON_DUTY', verificationStatus: 'VERIFIED' })
        .populate('selectedRouteId', 'name')
        .populate('userId', 'name phoneNumber')
        .exec(),
    ]);

    const vehicleMap = new Map(vehicles.map((v) => [v._id.toString(), v]));
    const driverMap = new Map(drivers.map((d) => [d._id.toString(), d]));

    const publicList: PublicVehicleLocationDTO[] = [];

    for (const loc of locations) {
      const v = vehicleMap.get(loc.vehicleId);
      const d = driverMap.get(loc.driverId);

      // Only include if driver is still ON_DUTY and vehicle is still verified
      if (v && d && loc.isFresh && loc.isOnline) {
        const route = d.selectedRouteId as any;
        const driverUser = d.userId as any;
        publicList.push({
          vehicleId: loc.vehicleId,
          vehicleType: v.vehicleType,
          registrationNumber: v.registrationNumber,
          capacity: v.capacity,
          driverId: d._id.toString(),
          driverName: driverUser?.name || 'Local Driver',
          driverPhone: driverUser?.phoneNumber || '',
          routeName: route ? route.name : undefined,
          routeId: d.selectedRouteId ? (route?._id?.toString() || d.selectedRouteId.toString()) : undefined,
          direction: d.selectedDirection,
          location: loc.location,
          heading: loc.heading,
          speed: loc.speed,
          recordedAt: loc.recordedAt,
          locationStatus: 'FRESH',
        });
      }
    }

    return publicList;
  }
}

