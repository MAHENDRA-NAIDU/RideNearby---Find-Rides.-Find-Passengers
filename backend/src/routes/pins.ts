/**
 * Waiting Pin Routes — Passenger waiting pin placement, cancellation, discovery & driver matching.
 *
 * Endpoints:
 *   POST   /api/v1/pins              — Passenger creates a waiting pin
 *   GET    /api/v1/pins/me           — Passenger retrieves own active pin
 *   GET    /api/v1/pins/nearby       — Drivers/passengers discover nearby active pins
 *   DELETE /api/v1/pins/:pinId       — Passenger cancels own waiting pin
 *   GET    /api/v1/pins/:pinId/matches — Matching relevant nearby on-duty drivers
 */
import { Router, Request, Response } from 'express';
import { authenticate, requireVerifiedPhone } from '../middleware/auth';
import { pinCreateRateLimiter } from '../middleware/rateLimiter';
import { PinService } from '../services/pinService';
import { MatchingService } from '../services/matchingService';
import { RealtimeBroadcaster } from '../realtime';
import { CreateWaitingPinSchema, NearbyPinsSchema } from '../validation/pin';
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

// All pin management routes require authentication & verified phone
router.use(authenticate);
router.use(requireVerifiedPhone);

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

/**
 * POST /api/v1/pins
 * Authenticated passenger places a temporary waiting pin.
 */
router.post('/', pinCreateRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const passengerId = req.user!.id;

    const parseResult = CreateWaitingPinSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid pin data');
      return;
    }

    const pin = await PinService.createPin(passengerId, parseResult.data);

    // Broadcast pin to town room and dispatch route-aware driver alerts
    await RealtimeBroadcaster.broadcastPinCreated(pin);

    sendCreated(res, { pin }, 'Waiting pin placed successfully');
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else if (error.message?.startsWith('VALIDATION_ERROR:')) {
      sendValidationError(res, error.message.replace('VALIDATION_ERROR: ', ''));
    } else {
      sendServerError(res, 'Failed to create waiting pin.');
    }
  }
});

/**
 * GET /api/v1/pins/me
 * Passenger views their own current active pin (if any).
 */
router.get('/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const passengerId = req.user!.id;
    const pin = await PinService.getMyActivePin(passengerId);

    if (!pin) {
      sendNotFound(res, 'No active waiting pin found.');
      return;
    }

    sendSuccess(res, { pin }, 'Active waiting pin retrieved');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve active pin.');
  }
});

/**
 * GET /api/v1/pins/nearby
 * Discover active waiting pins in a town or around coordinates (for drivers to see demand).
 */
router.get('/nearby', async (req: Request, res: Response): Promise<void> => {
  try {
    const parseResult = NearbyPinsSchema.safeParse(req.query);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid query parameters');
      return;
    }

    const { townId, lng, lat, radius } = parseResult.data;
    const pins = await PinService.getNearbyPins(townId, lng, lat, radius);
    sendSuccess(res, { pins, total: pins.length }, 'Waiting pins retrieved successfully');
  } catch (error: any) {
    if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else {
      sendServerError(res, 'Failed to retrieve waiting pins.');
    }
  }
});

/**
 * DELETE /api/v1/pins/:pinId
 * Passenger cancels their own waiting pin.
 */
router.delete('/:pinId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { pinId } = req.params;
    if (!isValidObjectId(pinId)) {
      sendValidationError(res, 'Invalid pin ID format.');
      return;
    }

    const passengerId = req.user!.id;
    const pin = await PinService.cancelPin(pinId, passengerId);

    // Broadcast cancellation to town room
    RealtimeBroadcaster.broadcastPinCancelled(pin.id, pin.townId);

    sendSuccess(res, { pin }, 'Waiting pin cancelled successfully');
  } catch (error: any) {
    if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else if (error.message?.startsWith('FORBIDDEN:')) {
      sendForbidden(res, error.message.replace('FORBIDDEN: ', ''));
    } else if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to cancel waiting pin.');
    }
  }
});

/**
 * GET /api/v1/pins/:pinId/matches
 * Finds relevant, active on-duty drivers traveling near a waiting pin.
 */
router.get('/:pinId/matches', async (req: Request, res: Response): Promise<void> => {
  try {
    const { pinId } = req.params;
    if (!isValidObjectId(pinId)) {
      sendValidationError(res, 'Invalid pin ID format.');
      return;
    }

    const matches = await MatchingService.findRelevantDriversForPin(pinId);
    sendSuccess(res, { matches, total: matches.length }, 'Relevant drivers retrieved');
  } catch (error: any) {
    if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else {
      sendServerError(res, 'Failed to match drivers for waiting pin.');
    }
  }
});

export default router;

