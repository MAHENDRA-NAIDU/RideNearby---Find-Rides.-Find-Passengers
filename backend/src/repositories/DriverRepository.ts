import { Types } from 'mongoose';
import { Driver, IDriver, IDriverDocument, DriverDutyStatus, DriverVerificationStatus, DriverDirection } from '../models/Driver';

export interface DriverDTO {
  id: string;
  userId: string;
  verificationStatus: DriverVerificationStatus;
  dutyStatus: DriverDutyStatus;
  selectedRouteId?: string | null;
  selectedDirection?: DriverDirection;
  activeVehicleId?: string | null;
  dutyStartedAt?: Date | null;
  licenseNumber?: string | null;
  licenseFrontUrl?: string | null;
  licenseBackUrl?: string | null;
  selfieUrl?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: Date | null;
  reviewNotes?: string | null;
  rejectionReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export class DriverRepository {
  static toDTO(doc: IDriverDocument): DriverDTO {
    return {
      id: doc._id.toString(),
      userId: doc.userId.toString(),
      verificationStatus: doc.verificationStatus,
      dutyStatus: doc.dutyStatus,
      selectedRouteId: doc.selectedRouteId ? doc.selectedRouteId.toString() : null,
      selectedDirection: doc.selectedDirection,
      activeVehicleId: doc.activeVehicleId ? doc.activeVehicleId.toString() : null,
      dutyStartedAt: doc.dutyStartedAt || null,
      licenseNumber: doc.licenseNumber || null,
      licenseFrontUrl: doc.licenseFrontUrl || null,
      licenseBackUrl: doc.licenseBackUrl || null,
      selfieUrl: doc.selfieUrl || null,
      verifiedBy: doc.verifiedBy ? doc.verifiedBy.toString() : null,
      verifiedAt: doc.verifiedAt || null,
      reviewNotes: doc.reviewNotes || null,
      rejectionReason: doc.rejectionReason || null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  static async create(data: { userId: string | Types.ObjectId }): Promise<DriverDTO> {
    const driver = new Driver({
      userId: new Types.ObjectId(data.userId),
      verificationStatus: 'PENDING',
      dutyStatus: 'OFF_DUTY',
    });
    const saved = await driver.save();
    return this.toDTO(saved);
  }

  static async findById(id: string): Promise<DriverDTO | null> {
    const doc = await Driver.findById(id).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async findByUserId(userId: string): Promise<DriverDTO | null> {
    const doc = await Driver.findOne({ userId: new Types.ObjectId(userId) }).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async updateDutyStatus(
    driverId: string,
    dutyStatus: DriverDutyStatus,
    routeId?: string | null,
    direction?: DriverDirection
  ): Promise<DriverDTO | null> {
    const updates: Partial<IDriver> = { dutyStatus };
    if (routeId !== undefined) {
      updates.selectedRouteId = routeId ? new Types.ObjectId(routeId) : null;
    }
    if (direction !== undefined) {
      updates.selectedDirection = direction;
    }

    const updated = await Driver.findByIdAndUpdate(driverId, updates, { new: true, runValidators: true }).exec();
    return updated ? this.toDTO(updated) : null;
  }

  static async updateVerificationStatus(
    driverId: string,
    status: DriverVerificationStatus
  ): Promise<DriverDTO | null> {
    const updated = await Driver.findByIdAndUpdate(
      driverId,
      { verificationStatus: status },
      { new: true, runValidators: true }
    ).exec();
    return updated ? this.toDTO(updated) : null;
  }
}

