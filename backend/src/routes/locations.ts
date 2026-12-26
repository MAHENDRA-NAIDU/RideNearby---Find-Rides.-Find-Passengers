/**
 * Location Routes — GPS updates from drivers and live vehicle discovery for passengers.
 *
 * Driver Endpoints:
 *   POST /api/v1/locations/update       — Driver submits GPS ping
 *
 * Public Discovery Endpoints:
 *   GET  /api/v1/locations/town/:townId — View all active, fresh vehicles in a town
 *   GET  /api/v1/locations/nearby       — View active, fresh vehicles near coordinates
 *   GET  /api/v1/locations/vehicle/:vehicleId — Single vehicle location status
 */
import { Router, Request, Response } from 'express';
import { authenticate, requireVerifiedPhone } from '../middleware/auth';
import { locationUpdateRateLimiter } from '../middleware/rateLimiter';
import { LocationService } from '../services/locationService';
import { RealtimeBroadcaster } from '../realtime';
import {
  UpdateLocationSchema,
  NearbyLocationsSchema,
  TownLocationsSchema,
} from '../validation/location';
import {
  sendSuccess,
  sendNotFound,
  sendValidationError,
  sendForbidden,
  sendServerError,
} from '../utils/response';
import mongoose from 'mongoose';

const router = Router();

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

// ─── Driver GPS Update ────────────────────────────────────────────────────────

/**
 * POST /api/v1/locations/update
 * Driver submits a live GPS ping while on duty.
 */
router.post(
  '/update',
  authenticate,
  requireVerifiedPhone,
  locationUpdateRateLimiter,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;

      const parseResult = UpdateLocationSchema.safeParse(req.body);
      if (!parseResult.success) {
        sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid location data');
        return;
      }

      const location = await LocationService.updateLocation(userId, parseResult.data);

      // Broadcast update to real-time subscribers in the town room
      await RealtimeBroadcaster.broadcastLocationUpdate(location);

      sendSuccess(res, { location }, 'Location updated successfully');
    } catch (error: any) {
      if (error.message?.startsWith('NOT_FOUND:')) {
        sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
      } else if (error.message?.startsWith('FORBIDDEN:')) {
        sendForbidden(res, error.message.replace('FORBIDDEN: ', ''));
      } else if (error.message?.startsWith('VALIDATION_ERROR:')) {
        sendValidationError(res, error.message.replace('VALIDATION_ERROR: ', ''));
      } else {
        sendServerError(res, 'Failed to update location.');
      }
    }
  }
);

// ─── Public Passenger Discovery ───────────────────────────────────────────────

/**
 * GET /api/v1/locations/town/:townId
 * Browse all fresh, on-duty vehicles operating in a selected town.
 * Map browsing does not require passenger to share precise GPS coordinates.
 */
router.get('/town/:townId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { townId } = req.params;
    if (!isValidObjectId(townId)) {
      sendValidationError(res, 'Invalid town ID format.');
      return;
    }

    const parseResult = TownLocationsSchema.safeParse(req.query);
    const limit = parseResult.success ? parseResult.data.limit : 50;

    const vehicles = await LocationService.getTownVehicles(townId, limit);
    sendSuccess(res, { vehicles, total: vehicles.length }, 'Active vehicles retrieved successfully');
  } catch (error: any) {
    if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else {
      sendServerError(res, 'Failed to retrieve town vehicles.');
    }
  }
});

/**
 * GET /api/v1/locations/nearby
 * Find fresh, on-duty vehicles near specified coordinates within a radius.
 */
router.get('/nearby', async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = NearbyLocationsSchema.safeParse(req.query);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid query parameters');
      return;
    }

    const { townId, lng, lat, radius, limit } = parseResult.data;
    const vehicles = await LocationService.getNearbyVehicles(townId, lng, lat, radius, limit);
    sendSuccess(res, { vehicles, total: vehicles.length }, 'Nearby vehicles retrieved successfully');
  } catch (error: any) {
    if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else {
      sendServerError(res, 'Failed to retrieve nearby vehicles.');
    }
  }
});

/**
 * GET /api/v1/locations/vehicle/:vehicleId
 * Retrieve the current location and freshness status for a single vehicle.
 */
router.get('/vehicle/:vehicleId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { vehicleId } = req.params;
    if (!isValidObjectId(vehicleId)) {
      sendValidationError(res, 'Invalid vehicle ID format.');
      return;
    }

    const location = await LocationService.getVehicleLocation(vehicleId);
    if (!location) {
      sendNotFound(res, 'No location record found for this vehicle.');
      return;
    }

    sendSuccess(res, { location }, 'Vehicle location retrieved');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve vehicle location.');
  }
});

export default router;

