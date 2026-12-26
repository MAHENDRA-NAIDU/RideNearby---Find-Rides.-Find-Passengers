/**
 * Route Routes — Public & Admin endpoints for route management.
 *
 * Public:
 *   GET /api/v1/routes/:routeId   — Get a single route by ID
 *
 * Admin (ADMIN role required):
 *   POST   /api/v1/admin/routes           — Create a route
 *   PATCH  /api/v1/admin/routes/:routeId  — Update a route
 *   DELETE /api/v1/admin/routes/:routeId  — Deactivate (soft-delete) a route
 *
 * Note: GET /api/v1/towns/:townId/routes is handled in towns.ts
 */
import { Router, Request, Response } from 'express';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { RouteService } from '../services/routeService';
import { CreateRouteSchema, UpdateRouteSchema } from '../validation/route';
import {
  sendSuccess,
  sendCreated,
  sendNotFound,
  sendValidationError,
  sendConflict,
  sendForbidden,
  sendServerError,
} from '../utils/response';
import mongoose from 'mongoose';

const router = Router();

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

// ─── Public Endpoints ─────────────────────────────────────────────────────────

/**
 * GET /api/v1/routes/:routeId
 * Get a single route by ID.
 */
router.get('/:routeId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { routeId } = req.params;
    if (!isValidObjectId(routeId)) {
      sendValidationError(res, 'Invalid route ID format.');
      return;
    }

    const route = await RouteService.getRouteById(routeId);
    if (!route) {
      sendNotFound(res, 'Route not found.');
      return;
    }

    sendSuccess(res, { route }, 'Route retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve route.');
  }
});

// ─── Admin Endpoints ──────────────────────────────────────────────────────────

/**
 * POST /api/v1/admin/routes
 * Admin: Create a new route.
 */
router.post(
  '/admin',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const parseResult = CreateRouteSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
        return;
      }

      const route = await RouteService.createRoute(parseResult.data);
      sendCreated(res, { route }, 'Route created successfully');
    } catch (error: any) {
      if (error.message?.startsWith('CONFLICT:')) {
        sendConflict(res, error.message.replace('CONFLICT: ', ''));
      } else if (error.message?.startsWith('NOT_FOUND:')) {
        sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
      } else if (error.message?.startsWith('FORBIDDEN:')) {
        sendForbidden(res, error.message.replace('FORBIDDEN: ', ''));
      } else {
        sendServerError(res, 'Failed to create route.');
      }
    }
  }
);

/**
 * PATCH /api/v1/admin/routes/:routeId
 * Admin: Update a route.
 */
router.patch(
  '/admin/:routeId',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { routeId } = req.params;
      if (!isValidObjectId(routeId)) {
        sendValidationError(res, 'Invalid route ID format.');
        return;
      }

      const parseResult = UpdateRouteSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
        return;
      }

      const route = await RouteService.updateRoute(routeId, parseResult.data);
      if (!route) {
        sendNotFound(res, 'Route not found.');
        return;
      }

      sendSuccess(res, { route }, 'Route updated successfully');
    } catch (error: any) {
      if (error.message?.startsWith('CONFLICT:')) {
        sendConflict(res, error.message.replace('CONFLICT: ', ''));
      } else {
        sendServerError(res, 'Failed to update route.');
      }
    }
  }
);

/**
 * DELETE /api/v1/admin/routes/:routeId
 * Admin: Deactivate (soft-delete) a route.
 */
router.delete(
  '/admin/:routeId',
  authenticate,
  authorizeRoles('ADMIN'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { routeId } = req.params;
      if (!isValidObjectId(routeId)) {
        sendValidationError(res, 'Invalid route ID format.');
        return;
      }

      const route = await RouteService.deactivateRoute(routeId);
      if (!route) {
        sendNotFound(res, 'Route not found.');
        return;
      }

      sendSuccess(res, { route }, 'Route deactivated successfully');
    } catch (error: any) {
      sendServerError(res, 'Failed to deactivate route.');
    }
  }
);

export default router;

