/**
 * Reports Routes — Passenger incident/safety reporting and Admin review endpoints.
 */
import { Router, Request, Response } from 'express';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { ReportRepository, ReportDTO } from '../repositories/ReportRepository';
import { ReportStatus, ReportReason } from '../models/Report';
import {
  sendSuccess,
  sendCreated,
  sendNotFound,
  sendValidationError,
  sendServerError,
} from '../utils/response';
import { z } from 'zod';
import mongoose from 'mongoose';

const router = Router();

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

const CreateReportSchema = z.object({
  reportedUserId: z.string().optional(),
  relatedVehicleId: z.string().optional(),
  relatedPinId: z.string().optional(),
  reason: z.enum([
    'RUDE_BEHAVIOUR',
    'OVERCHARGING',
    'SAFETY_CONCERN',
    'FAKE_LOCATION',
    'INAPPROPRIATE_CONTENT',
    'OTHER',
  ]),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(1000),
});

const UpdateReportStatusSchema = z.object({
  status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']),
  adminNotes: z.string().trim().max(1000).optional(),
});

// ─── 1. Passenger: File a Report ─────────────────────────────────────────────

router.post('/', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = CreateReportSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid report data');
      return;
    }

    const report = await ReportRepository.create({
      reporterId: req.user!.id,
      reportedUserId: parseResult.data.reportedUserId || null,
      relatedVehicleId: parseResult.data.relatedVehicleId || null,
      relatedPinId: parseResult.data.relatedPinId || null,
      reason: parseResult.data.reason as ReportReason,
      description: parseResult.data.description,
    });

    sendCreated(res, { report }, 'Report filed successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to file report.');
  }
});

// ─── 2. Admin: Manage Reports ────────────────────────────────────────────────

router.get(
  '/admin',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const status = req.query.status as ReportStatus | undefined;
      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
      const skip = (page - 1) * limit;

      const validStatuses = ['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'];
      if (status && !validStatuses.includes(status)) {
        sendValidationError(res, `Status must be one of: ${validStatuses.join(', ')}`);
        return;
      }

      const reports = await ReportRepository.listReports(status ? { status } : {}, limit, skip);
      sendSuccess(res, { reports, total: reports.length }, 'Reports retrieved successfully');
    } catch (error: any) {
      sendServerError(res, 'Failed to retrieve reports.');
    }
  }
);

router.get(
  '/admin/:reportId',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { reportId } = req.params;
      if (!isValidObjectId(reportId)) {
        sendValidationError(res, 'Invalid report ID format.');
        return;
      }

      const report = await ReportRepository.findById(reportId);
      if (!report) {
        sendNotFound(res, 'Report not found.');
        return;
      }

      sendSuccess(res, { report }, 'Report details retrieved');
    } catch (error: any) {
      sendServerError(res, 'Failed to retrieve report.');
    }
  }
);

router.patch(
  '/admin/:reportId',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { reportId } = req.params;
      if (!isValidObjectId(reportId)) {
        sendValidationError(res, 'Invalid report ID format.');
        return;
      }

      const parseResult = UpdateReportStatusSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
        return;
      }

      const report = await ReportRepository.updateStatus(
        reportId,
        parseResult.data.status,
        parseResult.data.adminNotes
      );

      if (!report) {
        sendNotFound(res, 'Report not found.');
        return;
      }

      sendSuccess(res, { report }, 'Report status updated successfully');
    } catch (error: any) {
      sendServerError(res, 'Failed to update report.');
    }
  }
);

export default router;

