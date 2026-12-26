/**
 * Realtime Broadcaster — Single authority for broadcasting business events via Socket.IO.
 *
 * Guarantees:
 * - Only broadcasts events after successful database persistence.
 * - Broadcasts to isolated town rooms: "town:<townId>".
 * - Broadcasts private driver alerts to "driver:<driverId>".
 * - Enforces route-aware relevance matching and duplicate alert prevention.
 * - Supports Redis-backed distributed alert deduplication when REDIS_URL is configured,
 *   with graceful in-memory fallback for single-instance deployments.
 * - Strips all sensitive information from public payloads.
 */
import { Server as SocketIOServer } from 'socket.io';
import Redis from 'ioredis';
import { PublicVehicleLocationDTO, LocationService } from '../services/locationService';
import { WaitingPinDTO } from '../repositories/WaitingPinRepository';
import { MatchingService, DriverMatchDTO } from '../services/matchingService';
import { VehicleLocationDTO } from '../repositories/VehicleLocationRepository';
import { config } from '../config';

export interface PublicPinEventPayload {
  id: string;
  townId: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  status: string;
  expiresAt: Date;
  remainingSeconds: number;
  createdAt?: Date;
}

export interface DriverAlertPayload {
  pinId: string;
  townId: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  distanceMeters: number;
  expiresAt: Date;
  remainingSeconds: number;
}

export class RealtimeBroadcaster {
  private static io: SocketIOServer | null = null;
  private static redisClient: Redis | null = null;

  // In-memory fallback set for alert deduplication: "pinId:driverId" -> timestamp
  private static sentAlerts = new Map<string, number>();

  /**
   * Attach the Socket.IO server instance and configure deduplication engine.
   */
  static init(io: SocketIOServer): void {
    this.io = io;

    if (config.redisUrl && !this.redisClient) {
      try {
        this.redisClient = new Redis(config.redisUrl);
      } catch (err: any) {
        console.error('Failed to initialize Redis client for RealtimeBroadcaster:', err.message);
      }
    }

    // Periodically clean up old alert deduplication records every 10 minutes (for in-memory mode)
    setInterval(() => {
      const cutoff = Date.now() - 30 * 60 * 1000; // 30 minutes
      for (const [key, timestamp] of this.sentAlerts.entries()) {
        if (timestamp < cutoff) {
          this.sentAlerts.delete(key);
        }
      }
    }, 10 * 60 * 1000).unref();
  }

  static getIO(): SocketIOServer | null {
    return this.io;
  }

  /**
   * Broadcast updated vehicle location to passengers in the town room.
   */
  static async broadcastLocationUpdate(location: VehicleLocationDTO): Promise<void> {
    if (!this.io) return;

    try {
      // Obtain sanitized public vehicle DTO
      const publicVehicles = await LocationService.getTownVehicles(location.townId, 100);
      const vehicle = publicVehicles.find((v) => v.vehicleId === location.vehicleId);

      if (vehicle) {
        this.io.to(`town:${location.townId}`).emit('location:updated', vehicle);
      }
    } catch (err: any) {
      if (config.env !== 'test') {
        console.error('Error broadcasting location update:', err.message);
      }
    }
  }

  /**
   * Broadcast that a vehicle has gone offline (e.g. duty ended or became stale).
   */
  static broadcastVehicleOffline(townId: string, vehicleId: string): void {
    if (!this.io) return;
    this.io.to(`town:${townId}`).emit('vehicle:offline', { townId, vehicleId });
  }

  /**
   * Broadcast a newly placed waiting pin:
   * 1. Public broadcast to all clients in the town room.
   * 2. Route-aware private alerts to eligible nearby on-duty drivers.
   */
  static async broadcastPinCreated(pin: WaitingPinDTO): Promise<DriverMatchDTO[]> {
    if (!this.io) return [];

    const publicPayload: PublicPinEventPayload = {
      id: pin.id,
      townId: pin.townId,
      location: pin.location,
      status: pin.status,
      expiresAt: pin.expiresAt,
      remainingSeconds: pin.remainingSeconds,
      createdAt: pin.createdAt,
    };

    // 1. Broadcast to town room (for passengers and drivers browsing town map)
    this.io.to(`town:${pin.townId}`).emit('pin:created', publicPayload);

    // 2. Identify relevant on-duty drivers and send private driver alerts
    try {
      const matches = await MatchingService.findRelevantDriversForPin(pin.id);

      for (const match of matches) {
        const dedupeKey = `${pin.id}:${match.driverId}`;

        // Duplicate alert prevention: Check Redis if available, else in-memory Map
        if (this.redisClient) {
          try {
            // SET key value EX seconds NX: Only sets if not already present
            const acquired = await this.redisClient.set(
              `ridenearby:alert:${dedupeKey}`,
              '1',
              'EX',
              900,
              'NX'
            );
            if (!acquired) {
              continue; // Duplicate alert suppressed across cluster
            }
          } catch {
            // Fall back to in-memory check if Redis query encounters temporary error
            if (this.sentAlerts.has(dedupeKey)) continue;
            this.sentAlerts.set(dedupeKey, Date.now());
          }
        } else {
          if (this.sentAlerts.has(dedupeKey)) {
            continue; // Duplicate alert suppressed in-memory
          }
          this.sentAlerts.set(dedupeKey, Date.now());
        }

        const alertPayload: DriverAlertPayload = {
          pinId: pin.id,
          townId: pin.townId,
          location: pin.location,
          distanceMeters: match.distanceMeters,
          expiresAt: pin.expiresAt,
          remainingSeconds: pin.remainingSeconds,
        };

        // Emit to driver's private room
        this.io.to(`driver:${match.driverId}`).emit('driver:alert', alertPayload);
      }

      return matches;
    } catch (err: any) {
      if (config.env !== 'test') {
        console.error('Error sending driver alerts for pin:', err.message);
      }
      return [];
    }
  }

  /**
   * Broadcast that a passenger has cancelled their waiting pin.
   */
  static broadcastPinCancelled(pinId: string, townId: string): void {
    if (!this.io) return;
    this.io.to(`town:${townId}`).emit('pin:cancelled', { pinId, townId });
  }

  /**
   * Broadcast that a waiting pin has expired.
   */
  static broadcastPinExpired(pinId: string, townId: string): void {
    if (!this.io) return;
    this.io.to(`town:${townId}`).emit('pin:expired', { pinId, townId });
  }

  /**
   * Reset deduplication cache (useful for testing or cache clearing).
   */
  static clearAlertCache(): void {
    this.sentAlerts.clear();
  }

  static async close(): Promise<void> {
    if (this.redisClient) {
      await this.redisClient.quit().catch(() => {});
      this.redisClient = null;
    }
    this.sentAlerts.clear();
  }
}
