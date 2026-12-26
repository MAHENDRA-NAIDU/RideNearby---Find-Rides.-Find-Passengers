import { Types, FilterQuery } from 'mongoose';
import { Report, IReport, IReportDocument, ReportReason, ReportStatus } from '../models/Report';

export interface ReportDTO {
  id: string;
  reporterId: string;
  reportedUserId?: string | null;
  relatedVehicleId?: string | null;
  relatedPinId?: string | null;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  adminNotes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export class ReportRepository {
  static toDTO(doc: IReportDocument): ReportDTO {
    return {
      id: doc._id.toString(),
      reporterId: doc.reporterId.toString(),
      reportedUserId: doc.reportedUserId ? doc.reportedUserId.toString() : null,
      relatedVehicleId: doc.relatedVehicleId ? doc.relatedVehicleId.toString() : null,
      relatedPinId: doc.relatedPinId ? doc.relatedPinId.toString() : null,
      reason: doc.reason,
      description: doc.description,
      status: doc.status,
      adminNotes: doc.adminNotes,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  static async create(data: {
    reporterId: string | Types.ObjectId;
    reportedUserId?: string | Types.ObjectId | null;
    relatedVehicleId?: string | Types.ObjectId | null;
    relatedPinId?: string | Types.ObjectId | null;
    reason: ReportReason;
    description: string;
  }): Promise<ReportDTO> {
    const report = new Report({
      reporterId: new Types.ObjectId(data.reporterId),
      reportedUserId: data.reportedUserId ? new Types.ObjectId(data.reportedUserId) : null,
      relatedVehicleId: data.relatedVehicleId ? new Types.ObjectId(data.relatedVehicleId) : null,
      relatedPinId: data.relatedPinId ? new Types.ObjectId(data.relatedPinId) : null,
      reason: data.reason,
      description: data.description.trim(),
    });

    const saved = await report.save();
    return this.toDTO(saved);
  }

  static async findById(id: string): Promise<ReportDTO | null> {
    const doc = await Report.findById(id).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async listReports(filter: { status?: ReportStatus } = {}, limit = 50, skip = 0): Promise<ReportDTO[]> {
    const query: FilterQuery<IReportDocument> = {};
    if (filter.status) {
      query.status = filter.status;
    }

    const docs = await Report.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).exec();
    return docs.map((d) => this.toDTO(d));
  }

  static async updateStatus(id: string, status: ReportStatus, adminNotes?: string): Promise<ReportDTO | null> {
    const updates: Partial<IReport> = { status };
    if (adminNotes !== undefined) {
      updates.adminNotes = adminNotes;
    }

    const updated = await Report.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).exec();
    return updated ? this.toDTO(updated) : null;
  }
}

