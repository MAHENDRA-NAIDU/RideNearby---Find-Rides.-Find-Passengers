/**
 * Town Routes — Public & Admin endpoints for town management.
 *
 * Public:
 *   GET /api/v1/towns              — List active towns (supports ?q= search, ?state=)
 *   GET /api/v1/towns/:townId      — Get a single active town
 *   GET /api/v1/towns/:townId/routes — Get active routes for a town
 *
 * Admin (ADMIN role required):
 *   POST   /api/v1/admin/towns           — Create a town
 *   PATCH  /api/v1/admin/towns/:townId   — Update a town
 *   DELETE /api/v1/admin/towns/:townId   — Deactivate (soft-delete) a town
 */
import { Router, Request, Response } from 'express';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { TownService } from '../services/townService';
import { CreateTownSchema, UpdateTownSchema, TownSearchSchema } from '../validation/town';
import {
  sendSuccess,
  sendCreated,
  sendError,
  sendNotFound,
  sendValidationError,
  sendConflict,
  sendServerError,
} from '../utils/response';
import mongoose from 'mongoose';

const router = Router();

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

// ─── Public Endpoints ─────────────────────────────────────────────────────────

/**
 * GET /api/v1/towns
 * List active towns. Supports optional ?q=<search> and ?state=<state> filters.
 */
router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = TownSearchSchema.safeParse(req.query);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid query parameters');
      return;
    }

    const result = await TownService.listActiveTowns(parseResult.data);
    sendSuccess(res, result, 'Towns retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve towns.');
  }
});

/**
 * GET /api/v1/towns/:townId
 * Get a single active town by ID.
 */
router.get('/:townId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { townId } = req.params;
    if (!isValidObjectId(townId)) {
      sendValidationError(res, 'Invalid town ID format.');
      return;
    }

    const town = await TownService.getTownById(townId);
    if (!town) {
      sendNotFound(res, 'Town not found or is no longer active.');
      return;
    }

    sendSuccess(res, { town }, 'Town retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve town.');
  }
});

/**
 * GET /api/v1/towns/:townId/routes
 * List active routes for a specific town.
 */
router.get('/:townId/routes', async (req: Request, res: Response): Promise<void> => {
  try {
    const { townId } = req.params;
    if (!isValidObjectId(townId)) {
      sendValidationError(res, 'Invalid town ID format.');
      return;
    }

    const town = await TownService.getTownById(townId);
    if (!town) {
      sendNotFound(res, 'Town not found or is no longer active.');
      return;
    }

    const routes = await TownService.getTownRoutes(townId);
    sendSuccess(res, { routes, total: routes.length }, 'Routes retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve routes.');
  }
});

// ─── Admin Endpoints ──────────────────────────────────────────────────────────

/**
 * POST /api/v1/admin/towns
 * Admin: Create a new town.
 */
router.post(
  '/admin',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const parseResult = CreateTownSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
        return;
      }

      const town = await TownService.createTown(parseResult.data as any);
      sendCreated(res, { town }, 'Town created successfully');
    } catch (error: any) {
      if (error.message?.startsWith('CONFLICT:')) {
        sendConflict(res, error.message.replace('CONFLICT: ', ''));
      } else {
        sendServerError(res, 'Failed to create town.');
      }
    }
  }
);

/**
 * PATCH /api/v1/admin/towns/:townId
 * Admin: Update a town's details.
 */
router.patch(
  '/admin/:townId',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { townId } = req.params;
      if (!isValidObjectId(townId)) {
        sendValidationError(res, 'Invalid town ID format.');
        return;
      }

      const parseResult = UpdateTownSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
        return;
      }

      const town = await TownService.updateTown(townId, parseResult.data as any);
      if (!town) {
        sendNotFound(res, 'Town not found.');
        return;
      }

      sendSuccess(res, { town }, 'Town updated successfully');
    } catch (error: any) {
      if (error.message?.startsWith('CONFLICT:')) {
        sendConflict(res, error.message.replace('CONFLICT: ', ''));
      } else {
        sendServerError(res, 'Failed to update town.');
      }
    }
  }
);

/**
 * DELETE /api/v1/admin/towns/:townId
 * Admin: Deactivate (soft-delete) a town and all its routes.
 */
router.delete(
  '/admin/:townId',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { townId } = req.params;
      if (!isValidObjectId(townId)) {
        sendValidationError(res, 'Invalid town ID format.');
        return;
      }

      const town = await TownService.deactivateTown(townId);
      if (!town) {
        sendNotFound(res, 'Town not found.');
        return;
      }

      sendSuccess(res, { town }, 'Town deactivated successfully');
    } catch (error: any) {
      sendServerError(res, 'Failed to deactivate town.');
    }
  }
);

export default router;
