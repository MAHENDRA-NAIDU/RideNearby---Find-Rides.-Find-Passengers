/**
 * DriverService — Business logic for driver registration, verification, duty and route selection.
 *
 * Key design decisions:
 * - A driver profile is separate from the User record. A user with role PASSENGER
 *   can apply to become a driver. The User.role field is updated to DRIVER only
 *   after an admin verifies the driver profile. This keeps role transitions auditable.
 * - Duty can only start when: driver is VERIFIED, has a verified vehicle, has selected
 *   an active route, and is not already on duty.
 */
import { Types } from 'mongoose';
import { Driver } from '../models/Driver';
import { Vehicle } from '../models/Vehicle';
import { User } from '../models/User';
import { Route } from '../models/Route';
import { DriverRepository, DriverDTO } from '../repositories/DriverRepository';
import { VehicleRepository, VehicleDTO } from '../repositories/VehicleRepository';
import { VehicleLocationRepository } from '../repositories/VehicleLocationRepository';

export interface DriverProfileDTO extends DriverDTO {
  user?: {
    name: string;
    phoneNumber?: string;
    email?: string;
    username?: string;
    avatarUrl?: string;
    role: string;
  };
}

export interface DutyStateDTO {
  driverId: string;
  dutyStatus: string;
  selectedRouteId: string | null;
  selectedDirection: string;
  activeVehicleId?: string | null;
  dutyStartedAt?: Date | null;
}

export class DriverService {
  /**
   * Register a driver profile for the authenticated user.
   *
   * The user's role stays PASSENGER until an admin verifies the profile.
   * This prevents unverified drivers from appearing as DRIVER role on the map.
   *
   * Role model:
   * - User.role = PASSENGER → Driver.verificationStatus = PENDING → admin reviews
   * - Admin approves → Driver.verificationStatus = VERIFIED → User.role = DRIVER
   * - Admin rejects → Driver.verificationStatus = REJECTED
   */
  static async registerDriver(userId: string): Promise<DriverDTO> {
    // Prevent duplicate driver profile creation
    const existing = await DriverRepository.findByUserId(userId);
    if (existing) {
      throw new Error('CONFLICT: A driver profile already exists for this account.');
    }

    return DriverRepository.create({ userId });
  }

  /**
   * Get the driver profile for a user.
   */
  static async getDriverProfile(userId: string): Promise<DriverDTO | null> {
    return DriverRepository.findByUserId(userId);
  }

  /**
   * Admin: Get all driver profiles with optional status filter.
   */
  static async adminListDrivers(
    status?: string,
    page = 1,
    limit = 20
  ): Promise<{ drivers: DriverProfileDTO[]; total: number }> {
    const filter: Record<string, any> = {};
    if (status) filter.verificationStatus = status;

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      Driver.find(filter)
        .populate('userId', 'name phoneNumber email username avatarUrl role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      Driver.countDocuments(filter),
    ]);

    const drivers: DriverProfileDTO[] = docs.map((doc) => {
      const dto = DriverRepository.toDTO(doc);
      const populated = doc.userId as any;
      return {
        ...dto,
        user:
          populated && typeof populated === 'object' && populated.name
            ? {
                name: populated.name,
                phoneNumber: populated.phoneNumber,
                email: populated.email,
                username: populated.username,
                avatarUrl: populated.avatarUrl,
                role: populated.role,
              }
            : undefined,
      };
    });

    return { drivers, total };
  }

  /**
   * Admin: Get a single driver profile by driver ID, with user info.
   */
  static async adminGetDriver(driverId: string): Promise<DriverProfileDTO | null> {
    const doc = await Driver.findById(driverId)
      .populate('userId', 'name phoneNumber email username avatarUrl role')
      .exec();
    if (!doc) return null;

    const dto = DriverRepository.toDTO(doc);
    const populated = doc.userId as any;
    return {
      ...dto,
      user:
        populated && typeof populated === 'object' && populated.name
          ? {
              name: populated.name,
              phoneNumber: populated.phoneNumber,
              email: populated.email,
              username: populated.username,
              avatarUrl: populated.avatarUrl,
              role: populated.role,
            }
          : undefined,
    };
  }

  /**
   * Admin: Verify a driver profile.
   * Also promotes the User.role to DRIVER.
   *
   * This is the only place where User.role transitions to DRIVER.
   * Drivers cannot do this themselves.
   */
  static async verifyDriver(
    driverId: string,
    adminId: string,
    notes?: string
  ): Promise<DriverDTO | null> {
    const driver = await Driver.findById(driverId).exec();
    if (!driver) return null;

    if (driver.verificationStatus === 'VERIFIED') {
      throw new Error('CONFLICT: Driver is already verified.');
    }

    // Update verification status and audit metadata
    driver.verificationStatus = 'VERIFIED';
    driver.verifiedBy = new Types.ObjectId(adminId);
    driver.verifiedAt = new Date();
    driver.reviewNotes = notes || null;
    driver.rejectionReason = null;
    await driver.save();

    // Promote the user's role to DRIVER
    await User.findByIdAndUpdate(driver.userId, { role: 'DRIVER' }).exec();

    return DriverRepository.toDTO(driver);
  }

  /**
   * Admin: Reject a driver profile.
   * Keeps User.role as PASSENGER (the user is not a verified driver).
   */
  static async rejectDriver(
    driverId: string,
    adminId: string,
    reason: string
  ): Promise<DriverDTO | null> {
    const driver = await Driver.findById(driverId).exec();
    if (!driver) return null;

    if (driver.verificationStatus === 'VERIFIED') {
      throw new Error(
        'CONFLICT: Cannot reject an already verified driver. Deactivate their account instead.'
      );
    }

    driver.verificationStatus = 'REJECTED';
    driver.verifiedBy = new Types.ObjectId(adminId);
    driver.verifiedAt = new Date();
    driver.rejectionReason = reason;
    await driver.save();

    // Ensure user role stays PASSENGER (or reverts if somehow promoted)
    await User.findByIdAndUpdate(driver.userId, { role: 'PASSENGER' }).exec();

    return DriverRepository.toDTO(driver);
  }

  /**
   * Select a route and direction for duty.
   * Validated rules:
   * - Route must exist and be active.
   * - Direction must be supported by the route.
   * - Cannot change route while on duty.
   */
  static async selectRoute(
    driverId: string,
    routeId: string,
    direction: string
  ): Promise<DriverDTO | null> {
    const driver = await Driver.findById(driverId).exec();
    if (!driver) return null;

    // Cannot change route while on duty
    if (driver.dutyStatus === 'ON_DUTY') {
      throw new Error('FORBIDDEN: Cannot change route while on duty. End duty first.');
    }

    // Validate route
    const route = await Route.findById(routeId).exec();
    if (!route) {
      throw new Error('NOT_FOUND: Route does not exist.');
    }
    if (!route.isActive) {
      throw new Error('FORBIDDEN: Cannot select an inactive route.');
    }

    // Validate direction is supported by this route
    if (!route.directions.includes(direction)) {
      throw new Error(
        `VALIDATION_ERROR: Direction "${direction}" is not supported by this route. Allowed: ${route.directions.join(', ')}.`
      );
    }

    driver.selectedRouteId = new Types.ObjectId(routeId);
    driver.selectedDirection = direction as any;
    await driver.save();

    return DriverRepository.toDTO(driver);
  }

  /**
   * Start duty for a driver.
   *
   * Preconditions (all must be true):
   * 1. Driver profile exists and is VERIFIED.
   * 2. Driver has at least one active, VERIFIED vehicle.
   * 3. The specified vehicle belongs to this driver.
   * 4. Driver has a selected route that is currently active.
   * 5. Driver is not already ON_DUTY.
   */
  static async startDuty(
    driverId: string,
    vehicleId: string
  ): Promise<DutyStateDTO> {
    const driver = await Driver.findById(driverId).exec();
    if (!driver) throw new Error('NOT_FOUND: Driver profile not found.');

    if (driver.verificationStatus !== 'VERIFIED') {
      throw new Error(
        'FORBIDDEN: Only verified drivers can start duty. Your profile is pending admin approval.'
      );
    }

    if (driver.dutyStatus === 'ON_DUTY') {
      throw new Error('CONFLICT: You are already on duty.');
    }

    if (!driver.selectedRouteId) {
      throw new Error('FORBIDDEN: Please select a route before starting duty.');
    }

    // Validate the selected route is still active
    const route = await Route.findById(driver.selectedRouteId).exec();
    if (!route || !route.isActive) {
      throw new Error(
        'FORBIDDEN: Your selected route is no longer active. Please select a different route.'
      );
    }

    // Validate the vehicle belongs to this driver and is VERIFIED + active
    const vehicle = await Vehicle.findById(vehicleId).exec();
    if (!vehicle) {
      throw new Error('NOT_FOUND: Vehicle not found.');
    }
    if (vehicle.driverId.toString() !== driverId) {
      throw new Error('FORBIDDEN: This vehicle does not belong to you.');
    }
    if (vehicle.verificationStatus !== 'VERIFIED') {
      throw new Error(
        'FORBIDDEN: Vehicle is not verified. Only verified vehicles can be used for duty.'
      );
    }
    if (!vehicle.isActive) {
      throw new Error('FORBIDDEN: Vehicle is inactive.');
    }

    // All checks passed — set ON_DUTY and bind active vehicle
    const dutyStartedAt = new Date();
    driver.dutyStatus = 'ON_DUTY';
    driver.activeVehicleId = new Types.ObjectId(vehicleId);
    driver.dutyStartedAt = dutyStartedAt;
    await driver.save();

    return {
      driverId: driver._id.toString(),
      dutyStatus: 'ON_DUTY',
      selectedRouteId: driver.selectedRouteId?.toString() ?? null,
      selectedDirection: driver.selectedDirection ?? 'NONE',
      activeVehicleId: vehicleId,
      dutyStartedAt,
    };
  }

  /**
   * End duty for a driver.
   */
  static async endDuty(driverId: string): Promise<DutyStateDTO> {
    const driver = await Driver.findById(driverId).exec();
    if (!driver) throw new Error('NOT_FOUND: Driver profile not found.');

    if (driver.dutyStatus !== 'ON_DUTY') {
      throw new Error('CONFLICT: You are not currently on duty.');
    }

    const previousVehicleId = driver.activeVehicleId;

    driver.dutyStatus = 'OFF_DUTY';
    driver.activeVehicleId = null;
    driver.dutyStartedAt = null;
    await driver.save();

    // Mark the vehicle location as offline immediately
    if (previousVehicleId) {
      await VehicleLocationRepository.setVehicleOffline(previousVehicleId.toString());
    }

    return {
      driverId: driver._id.toString(),
      dutyStatus: 'OFF_DUTY',
      selectedRouteId: driver.selectedRouteId?.toString() ?? null,
      selectedDirection: driver.selectedDirection ?? 'NONE',
      activeVehicleId: null,
      dutyStartedAt: null,
    };
  }

  /**
   * Get the current duty status for a driver.
   */
  static async getDutyStatus(driverId: string): Promise<DutyStateDTO | null> {
    const driver = await Driver.findById(driverId).exec();
    if (!driver) return null;

    return {
      driverId: driver._id.toString(),
      dutyStatus: driver.dutyStatus,
      selectedRouteId: driver.selectedRouteId?.toString() ?? null,
      selectedDirection: driver.selectedDirection ?? 'NONE',
      activeVehicleId: driver.activeVehicleId ? driver.activeVehicleId.toString() : null,
      dutyStartedAt: driver.dutyStartedAt || null,
    };
  }
}

