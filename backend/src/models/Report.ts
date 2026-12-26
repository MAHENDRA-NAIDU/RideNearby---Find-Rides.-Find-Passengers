import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type ReportReason =
  | 'RUDE_BEHAVIOUR'
  | 'OVERCHARGING'
  | 'SAFETY_CONCERN'
  | 'FAKE_LOCATION'
  | 'INAPPROPRIATE_CONTENT'
  | 'OTHER';

export type ReportStatus = 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';

export interface IReport {
  reporterId: Types.ObjectId;
  reportedUserId?: Types.ObjectId | null;
  relatedVehicleId?: Types.ObjectId | null;
  relatedPinId?: Types.ObjectId | null;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  adminNotes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IReportDocument extends IReport, Document {}

const ReportSchema: Schema<IReportDocument> = new Schema(
  {
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter reference (reporterId) is required'],
    },
    reportedUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    relatedVehicleId: {
      type: Schema.Types.ObjectId,
      ref: 'Vehicle',
      default: null,
    },
    relatedPinId: {
      type: Schema.Types.ObjectId,
      ref: 'WaitingPin',
      default: null,
    },
    reason: {
      type: String,
      enum: {
        values: [
          'RUDE_BEHAVIOUR',
          'OVERCHARGING',
          'SAFETY_CONCERN',
          'FAKE_LOCATION',
          'INAPPROPRIATE_CONTENT',
          'OTHER',
        ],
        message: '{VALUE} is not a valid report reason',
      },
      required: [true, 'Report reason is required'],
    },
    description: {
      type: String,
      required: [true, 'Report description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters long'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    status: {
      type: String,
      enum: {
        values: ['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'],
        message: '{VALUE} is not a valid report status',
      },
      default: 'OPEN',
    },
    adminNotes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Admin notes cannot exceed 1000 characters'],
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
ReportSchema.index({ status: 1, createdAt: -1 });
ReportSchema.index({ reporterId: 1, createdAt: -1 });
ReportSchema.index({ reportedUserId: 1 }, { sparse: true });

export const Report: Model<IReportDocument> = mongoose.model<IReportDocument>('Report', ReportSchema);
