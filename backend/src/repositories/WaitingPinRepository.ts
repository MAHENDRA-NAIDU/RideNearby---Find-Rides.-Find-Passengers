import { Types } from 'mongoose';
import { WaitingPin, IWaitingPin, IWaitingPinDocument, WaitingPinStatus } from '../models/WaitingPin';
import { IGeoPoint } from '../types/geo';
import { config } from '../config';

export interface WaitingPinDTO {
  id: string;
  passengerId: string;
  townId: string;
  location: IGeoPoint;
  status: WaitingPinStatus;
  expiresAt: Date;
  remainingSeconds: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export class WaitingPinRepository {
  static toDTO(doc: IWaitingPinDocument): WaitingPinDTO {
    const isExp = doc.isExpired ? doc.isExpired() : (doc.status === 'EXPIRED' || (doc.status === 'ACTIVE' && new Date() >= doc.expiresAt));
    const remainingSeconds = doc.getRemainingSeconds
      ? doc.getRemainingSeconds()
      : Math.max(0, Math.round((doc.expiresAt.getTime() - Date.now()) / 1000));

    return {
      id: doc._id.toString(),
      passengerId: doc.passengerId.toString(),
      townId: doc.townId.toString(),
      location: doc.location,
      status: isExp && doc.status === 'ACTIVE' ? 'EXPIRED' : doc.status,
      expiresAt: doc.expiresAt,
      remainingSeconds,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  /**
   * Creates a waiting pin for a passenger.
   * Cancels any currently active pin for this passenger first to ensure single active pin.
   */
  static async create(data: {
    passengerId: string | Types.ObjectId;
    townId: string | Types.ObjectId;
    coordinates: [number, number]; // [lng, lat]
    ttlMinutes?: number;
  }): Promise<WaitingPinDTO> {
    const passengerObjId = new Types.ObjectId(data.passengerId);
    const townObjId = new Types.ObjectId(data.townId);

    // Update any previous active pin for this passenger: if expired, mark EXPIRED, otherwise CANCELLED
    const now = new Date();
    await Promise.all([
      WaitingPin.updateMany(
        {
          passengerId: passengerObjId,
          status: 'ACTIVE',
          expiresAt: { $lte: now },
        },
        {
          $set: { status: 'EXPIRED' },
        }
      ).exec(),
      WaitingPin.updateMany(
        {
          passengerId: passengerObjId,
          status: 'ACTIVE',
          expiresAt: { $gt: now },
        },
        {
          $set: { status: 'CANCELLED' },
        }
      ).exec(),
    ]);

    const ttlMs = (data.ttlMinutes || config.waitingPinTtlMinutes || 15) * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs);

    const pin = new WaitingPin({
      passengerId: passengerObjId,
      townId: townObjId,
      location: {
        type: 'Point',
        coordinates: data.coordinates,
      },
      status: 'ACTIVE',
      expiresAt,
    });

    const saved = await pin.save();
    return this.toDTO(saved);
  }

  static async findById(id: string): Promise<WaitingPinDTO | null> {
    const doc = await WaitingPin.findById(id).exec();
    return doc ? this.toDTO(doc) : null;
  }

  /**
   * Retrieves active waiting pins for a town, ensuring expired pins are excluded
   * even before MongoDB background TTL deletion runs.
   */
  static async findActiveByTown(townId: string): Promise<WaitingPinDTO[]> {
    const now = new Date();
    const docs = await WaitingPin.find({
      townId: new Types.ObjectId(townId),
      status: 'ACTIVE',
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .exec();

    return docs.map((d) => this.toDTO(d));
  }

  /**
   * Finds active waiting pins within a geographic radius in meters.
   */
  static async findNearbyActivePins(
    townId: string,
    lng: number,
    lat: number,
    maxDistanceMeters: number = 3000
  ): Promise<WaitingPinDTO[]> {
    const now = new Date();
    const docs = await WaitingPin.find({
      townId: new Types.ObjectId(townId),
      status: 'ACTIVE',
      expiresAt: { $gt: now },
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

    return docs.map((d) => this.toDTO(d));
  }

  /**
   * Finds the single active pin for a passenger, if any.
   */
  static async findActiveByPassenger(passengerId: string): Promise<WaitingPinDTO | null> {
    const now = new Date();
    const doc = await WaitingPin.findOne({
      passengerId: new Types.ObjectId(passengerId),
      status: 'ACTIVE',
      expiresAt: { $gt: now },
    }).exec();

    return doc ? this.toDTO(doc) : null;
  }

  /**
   * Cancels a waiting pin, verifying that only the owner can cancel it.
   */
  static async cancelPin(pinId: string, passengerId: string): Promise<WaitingPinDTO | null> {
    const updated = await WaitingPin.findOneAndUpdate(
      {
        _id: new Types.ObjectId(pinId),
        passengerId: new Types.ObjectId(passengerId),
        status: 'ACTIVE',
      },
      {
        $set: { status: 'CANCELLED' },
      },
      { new: true }
    ).exec();

    return updated ? this.toDTO(updated) : null;
  }

  /**
   * Application-level batch expiration of pins past expiresAt.
   */
  static async expireOldPins(): Promise<number> {
    const result = await WaitingPin.updateMany(
      {
        status: 'ACTIVE',
        expiresAt: { $lte: new Date() },
      },
      {
        $set: { status: 'EXPIRED' },
      }
    ).exec();

    return result.modifiedCount;
  }
}

