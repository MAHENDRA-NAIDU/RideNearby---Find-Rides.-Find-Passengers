/**
 * VehicleService — Business logic for vehicle registration and verification.
 *
 * A driver can register one or more vehicles.
 * Each vehicle starts with verificationStatus = PENDING.
 * Admin must verify the vehicle before it can be used for duty.
 * Drivers cannot verify their own vehicles.
 */
import { Vehicle } from '../models/Vehicle';
import { Driver } from '../models/Driver';
import { VehicleRepository, VehicleDTO } from '../repositories/VehicleRepository';
import { normalizeRegistrationNumber } from '../types/geo';
import { VehicleType } from '../models/Vehicle';
import { Types } from 'mongoose';

export interface RegisterVehicleData {
  driverId: string;
  vehicleType?: VehicleType;
  registrationNumber: string;
  capacity?: number;
  rcPhotoUrl?: string | null;
  vehiclePhotoUrl?: string | null;
}

export class VehicleService {
  /**
   * Register a new vehicle for a driver.
   * Normalizes the registration number and prevents duplicates.
   */
  static async registerVehicle(data: RegisterVehicleData): Promise<VehicleDTO> {
    const normalized = normalizeRegistrationNumber(data.registrationNumber);

    // Check for duplicate registration number across all drivers
    const existing = await VehicleRepository.findByRegistrationNumber(normalized);
    if (existing) {
      throw new Error(
        `CONFLICT: A vehicle with registration number "${normalized}" is already registered.`
      );
    }

    return VehicleRepository.create({
      driverId: data.driverId,
      vehicleType: data.vehicleType,
      registrationNumber: normalized,
      capacity: data.capacity,
      rcPhotoUrl: data.rcPhotoUrl ?? null,
      vehiclePhotoUrl: data.vehiclePhotoUrl ?? null,
    });
  }

  /**
   * Get all vehicles belonging to a driver.
   */
  static async getDriverVehicles(driverId: string): Promise<VehicleDTO[]> {
    return VehicleRepository.findByDriverId(driverId);
  }

  /**
   * Get a single vehicle by ID.
   * Verifies ownership so drivers cannot see other drivers' vehicles.
   */
  static async getVehicleById(
    vehicleId: string,
    requestingDriverId?: string
  ): Promise<VehicleDTO | null> {
    const vehicle = await VehicleRepository.findById(vehicleId);
    if (!vehicle) return null;

    // If a driver is requesting, ensure they own it
    if (requestingDriverId && vehicle.driverId !== requestingDriverId) {
      throw new Error('FORBIDDEN: This vehicle does not belong to you.');
    }

    return vehicle;
  }

  /**
   * Update a vehicle's details.
   * Only the owning driver can update their vehicle.
   * Cannot change registrationNumber after creation (prevents fraud).
   * Cannot change verificationStatus via this method (admin only).
   */
  static async updateVehicle(
    vehicleId: string,
    driverId: string,
    updates: {
      vehicleType?: VehicleType;
      capacity?: number;
      isActive?: boolean;
    }
  ): Promise<VehicleDTO | null> {
    const vehicle = await VehicleRepository.findById(vehicleId);
    if (!vehicle) return null;

    // Ownership check
    if (vehicle.driverId !== driverId) {
      throw new Error('FORBIDDEN: This vehicle does not belong to you.');
    }

    const safeUpdates: Record<string, any> = {};
    if (updates.vehicleType !== undefined) safeUpdates.vehicleType = updates.vehicleType;
    if (updates.capacity !== undefined) safeUpdates.capacity = updates.capacity;
    if (updates.isActive !== undefined) safeUpdates.isActive = updates.isActive;

    return VehicleRepository.update(vehicleId, safeUpdates);
  }

  /**
   * Admin: List vehicles with optional status filter and pagination.
   */
  static async adminListVehicles(
    status?: string,
    page = 1,
    limit = 20
  ): Promise<{ vehicles: VehicleDTO[]; total: number }> {
    const filter: Record<string, any> = {};
    if (status) filter.verificationStatus = status;

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      Vehicle.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      Vehicle.countDocuments(filter),
    ]);

    return {
      vehicles: docs.map((d) => VehicleRepository.toDTO(d)),
      total,
    };
  }

  /**
   * Admin: Verify a vehicle.
   * Records the admin who performed the verification.
   */
  static async verifyVehicle(
    vehicleId: string,
    adminId: string,
    notes?: string
  ): Promise<VehicleDTO | null> {
    const vehicle = await VehicleRepository.findById(vehicleId);
    if (!vehicle) return null;

    if (vehicle.verificationStatus === 'VERIFIED') {
      throw new Error('CONFLICT: Vehicle is already verified.');
    }

    return VehicleRepository.update(vehicleId, {
      verificationStatus: 'VERIFIED',
      verifiedBy: new Types.ObjectId(adminId),
      verifiedAt: new Date(),
      reviewNotes: notes || null,
      rejectionReason: null,
    });
  }

  /**
   * Admin: Reject a vehicle.
   * Requires a reason.
   */
  static async rejectVehicle(
    vehicleId: string,
    adminId: string,
    reason: string
  ): Promise<VehicleDTO | null> {
    const vehicle = await VehicleRepository.findById(vehicleId);
    if (!vehicle) return null;

    if (vehicle.verificationStatus === 'VERIFIED') {
      throw new Error(
        'CONFLICT: Cannot reject an already verified vehicle. Deactivate it instead.'
      );
    }

    return VehicleRepository.update(vehicleId, {
      verificationStatus: 'REJECTED',
      verifiedBy: new Types.ObjectId(adminId),
      verifiedAt: new Date(),
      rejectionReason: reason,
    });
  }
}

