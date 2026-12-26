import { Types } from 'mongoose';
import { Vehicle, IVehicle, IVehicleDocument, VehicleType, VehicleVerificationStatus } from '../models/Vehicle';
import { normalizeRegistrationNumber } from '../types/geo';

export interface VehicleDTO {
  id: string;
  driverId: string;
  vehicleType: VehicleType;
  registrationNumber: string;
  capacity?: number;
  rcPhotoUrl?: string | null;
  vehiclePhotoUrl?: string | null;
  verificationStatus: VehicleVerificationStatus;
  isActive: boolean;
  verifiedBy?: string | null;
  verifiedAt?: Date | null;
  reviewNotes?: string | null;
  rejectionReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export class VehicleRepository {
  static toDTO(doc: IVehicleDocument): VehicleDTO {
    return {
      id: doc._id.toString(),
      driverId: doc.driverId.toString(),
      vehicleType: doc.vehicleType,
      registrationNumber: doc.registrationNumber,
      capacity: doc.capacity,
      rcPhotoUrl: doc.rcPhotoUrl || null,
      vehiclePhotoUrl: doc.vehiclePhotoUrl || null,
      verificationStatus: doc.verificationStatus,
      isActive: doc.isActive,
      verifiedBy: doc.verifiedBy ? doc.verifiedBy.toString() : null,
      verifiedAt: doc.verifiedAt || null,
      reviewNotes: doc.reviewNotes || null,
      rejectionReason: doc.rejectionReason || null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  static async create(data: {
    driverId: string | Types.ObjectId;
    vehicleType?: VehicleType;
    registrationNumber: string;
    capacity?: number;
    rcPhotoUrl?: string | null;
    vehiclePhotoUrl?: string | null;
  }): Promise<VehicleDTO> {
    const vehicle = new Vehicle({
      ...data,
      driverId: new Types.ObjectId(data.driverId),
      registrationNumber: normalizeRegistrationNumber(data.registrationNumber),
    });
    const saved = await vehicle.save();
    return this.toDTO(saved);
  }

  static async findById(id: string): Promise<VehicleDTO | null> {
    const doc = await Vehicle.findById(id).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async findByDriverId(driverId: string): Promise<VehicleDTO[]> {
    const docs = await Vehicle.find({ driverId: new Types.ObjectId(driverId) }).exec();
    return docs.map((d) => this.toDTO(d));
  }

  static async findByRegistrationNumber(regNo: string): Promise<VehicleDTO | null> {
    const normalized = normalizeRegistrationNumber(regNo);
    const doc = await Vehicle.findOne({ registrationNumber: normalized }).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async update(id: string, updates: Partial<IVehicle>): Promise<VehicleDTO | null> {
    const updated = await Vehicle.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).exec();
    return updated ? this.toDTO(updated) : null;
  }
}

