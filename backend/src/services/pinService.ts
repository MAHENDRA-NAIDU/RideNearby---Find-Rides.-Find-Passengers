/**
 * PinService — Passenger Waiting Pin Management.
 *
 * Enforces:
 * - One active pin per passenger at any time
 * - Coordinates must fall within town geofence boundary (if configured)
 * - Configurable expiration (default 15 minutes) with real-time remaining seconds
 * - Passengers can only cancel their own pins
 * - Public pin listings never expose passenger identity or phone numbers
 */
import { Types } from 'mongoose';
import { Town } from '../models/Town';
import { WaitingPin } from '../models/WaitingPin';
import { WaitingPinRepository, WaitingPinDTO } from '../repositories/WaitingPinRepository';
import { isPointInBoundary, IGeoPoint } from '../types/geo';
import { config } from '../config';

export interface PublicWaitingPinDTO {
  id: string;
  townId: string;
  location: IGeoPoint;
  status: string;
  expiresAt: Date;
  remainingSeconds: number;
  createdAt?: Date;
}

export class PinService {
  /**
   * Passenger creates a new temporary waiting pin.
   * Prevents creating a second pin if one is currently active.
   */
  static async createPin(
    passengerId: string,
    data: {
      townId: string;
      coordinates: [number, number];
    }
  ): Promise<WaitingPinDTO> {
    // 1. Verify passenger does not already have an active pin
    const existing = await WaitingPinRepository.findActiveByPassenger(passengerId);
    if (existing) {
      throw new Error(
        'CONFLICT: You already have an active waiting pin. Cancel it before placing a new one.'
      );
    }

    // 2. Validate town exists and is active
    const town = await Town.findById(data.townId).exec();
    if (!town || !town.isActive) {
      throw new Error('NOT_FOUND: Town not found or is inactive.');
    }

    // 3. Geofence Boundary validation (if town has a defined boundary)
    if (town.boundary) {
      const isInside = isPointInBoundary(data.coordinates, town.boundary);
      if (!isInside) {
        throw new Error(
          `VALIDATION_ERROR: Pin coordinates fall outside the operating boundary for town "${town.name}".`
        );
      }
    }

    // 4. Create waiting pin with configured TTL
    return WaitingPinRepository.create({
      passengerId,
      townId: data.townId,
      coordinates: data.coordinates,
      ttlMinutes: config.waitingPinTtlMinutes,
    });
  }

  /**
   * Get the current active pin for the calling passenger.
   */
  static async getMyActivePin(passengerId: string): Promise<WaitingPinDTO | null> {
    return WaitingPinRepository.findActiveByPassenger(passengerId);
  }

  /**
   * Cancel an active pin.
   * Strictly enforces that only the pin's owner can cancel it.
   */
  static async cancelPin(pinId: string, passengerId: string): Promise<WaitingPinDTO> {
    const pin = await WaitingPin.findById(pinId).exec();
    if (!pin) {
      throw new Error('NOT_FOUND: Waiting pin not found.');
    }

    // Ownership verification
    if (pin.passengerId.toString() !== passengerId) {
      throw new Error('FORBIDDEN: You can only cancel your own waiting pin.');
    }

    if (pin.status !== 'ACTIVE') {
      throw new Error(`CONFLICT: Waiting pin is already ${pin.status.toLowerCase()}.`);
    }

    pin.status = 'CANCELLED';
    await pin.save();

    return WaitingPinRepository.toDTO(pin);
  }

  /**
   * Discover active waiting pins (used by drivers to see passengers waiting).
   * Strips all passenger IDs and sensitive info.
   */
  static async getNearbyPins(
    townId: string,
    lng?: number,
    lat?: number,
    radiusMeters = 3000
  ): Promise<PublicWaitingPinDTO[]> {
    const town = await Town.findById(townId).exec();
    if (!town || !town.isActive) {
      throw new Error('NOT_FOUND: Town not found or is inactive.');
    }

    let pins: WaitingPinDTO[];
    if (lng !== undefined && lat !== undefined) {
      pins = await WaitingPinRepository.findNearbyActivePins(townId, lng, lat, radiusMeters);
    } else {
      pins = await WaitingPinRepository.findActiveByTown(townId);
    }

    // Filter out expired pins and strip passenger identity
    const now = new Date();
    return pins
      .filter((p) => p.status === 'ACTIVE' && p.expiresAt > now)
      .map((p) => ({
        id: p.id,
        townId: p.townId,
        location: p.location,
        status: p.status,
        expiresAt: p.expiresAt,
        remainingSeconds: Math.max(0, Math.round((p.expiresAt.getTime() - Date.now()) / 1000)),
        createdAt: p.createdAt,
      }));
  }
}

