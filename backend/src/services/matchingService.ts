/**
 * MatchingService — Driver and Passenger Relevance Matching.
 *
 * Connects waiting passengers with active, nearby drivers traveling on relevant routes.
 *
 * Matching Criteria:
 * 1. Same Town: Both driver and passenger must be operating in the same town.
 * 2. Driver Eligibility: Driver must be VERIFIED and currently ON_DUTY.
 * 3. Vehicle Eligibility: Vehicle must be VERIFIED, active, and assigned to active duty.
 * 4. GPS Freshness: Vehicle location must be FRESH (within locationFreshnessMinutes).
 * 5. Proximity: Distance between vehicle and passenger pin must be within threshold (default 3000m).
 * 6. Exclusion: Offline, stale, unverified, or off-duty drivers are strictly excluded.
 */
import { Types } from 'mongoose';
import { WaitingPin } from '../models/WaitingPin';
import { Driver } from '../models/Driver';
import { Vehicle } from '../models/Vehicle';
import { Route } from '../models/Route';
import { VehicleLocation } from '../models/VehicleLocation';
import { calculateDistanceMeters, IGeoPoint } from '../types/geo';
import { config } from '../config';

export interface DriverMatchDTO {
  driverId: string;
  vehicleId: string;
  vehicleType: string;
  registrationNumber: string;
  capacity?: number;
  routeName?: string;
  routeId?: string;
  direction?: string;
  distanceMeters: number;
  location: IGeoPoint;
  lastUpdatedAt: Date;
}

export class MatchingService {
  /**
   * Find all eligible, nearby on-duty drivers relevant to a waiting pin.
   */
  static async findRelevantDriversForPin(
    pinId: string,
    maxDistanceMeters = config.matchingMaxDistanceMeters || 3000
  ): Promise<DriverMatchDTO[]> {
    const pin = await WaitingPin.findById(pinId).exec();
    if (!pin) {
      throw new Error('NOT_FOUND: Waiting pin not found.');
    }

    if (pin.status !== 'ACTIVE' || new Date() >= pin.expiresAt) {
      return []; // No matches for inactive or expired pins
    }

    const pinCoords: [number, number] = [
      pin.location.coordinates[0],
      pin.location.coordinates[1],
    ];

    // Find all online vehicle locations in the same town
    const freshnessCutoff = new Date(Date.now() - (config.locationFreshnessMinutes || 2) * 60 * 1000);
    const vehicleLocations = await VehicleLocation.find({
      townId: pin.townId,
      isOnline: true,
      recordedAt: { $gte: freshnessCutoff },
    }).exec();

    if (vehicleLocations.length === 0) {
      return [];
    }

    const matches: DriverMatchDTO[] = [];

    // Filter locations by distance and verify driver/vehicle on-duty status
    for (const vLoc of vehicleLocations) {
      const vCoords: [number, number] = [
        vLoc.location.coordinates[0],
        vLoc.location.coordinates[1],
      ];
      const distance = calculateDistanceMeters(pinCoords, vCoords);

      if (distance <= maxDistanceMeters) {
        // Verify driver is ON_DUTY, VERIFIED, and has this vehicle assigned
        const driver = await Driver.findOne({
          _id: vLoc.driverId,
          dutyStatus: 'ON_DUTY',
          verificationStatus: 'VERIFIED',
          activeVehicleId: vLoc.vehicleId,
        }).exec();

        if (!driver) continue;

        // Verify vehicle is VERIFIED and active
        const vehicle = await Vehicle.findOne({
          _id: vLoc.vehicleId,
          verificationStatus: 'VERIFIED',
          isActive: true,
        }).exec();

        if (!vehicle) continue;

        // Optional route details
        let routeName: string | undefined;
        let routeId: string | undefined;
        if (driver.selectedRouteId) {
          const route = await Route.findById(driver.selectedRouteId).exec();
          if (route && route.isActive) {
            routeName = route.name;
            routeId = route._id.toString();
          }
        }

        matches.push({
          driverId: driver._id.toString(),
          vehicleId: vehicle._id.toString(),
          vehicleType: vehicle.vehicleType,
          registrationNumber: vehicle.registrationNumber,
          capacity: vehicle.capacity,
          routeName,
          routeId,
          direction: driver.selectedDirection,
          distanceMeters: distance,
          location: vLoc.location,
          lastUpdatedAt: vLoc.recordedAt,
        });
      }
    }

    // Sort by proximity (closest vehicles first)
    matches.sort((a, b) => a.distanceMeters - b.distanceMeters);

    return matches;
  }
}

