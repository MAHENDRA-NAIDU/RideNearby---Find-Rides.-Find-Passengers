import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { Ride } from '../models/Ride';
import { ChatMessage } from '../models/ChatMessage';
import { Driver } from '../models/Driver';
import { sendSuccess, sendForbidden, sendNotFound, sendValidationError, sendServerError } from '../utils/response';

const router = Router();

router.use(authenticate);

/**
 * GET /api/v1/rides/my
 * Returns recent rides for the authenticated passenger or driver.
 */
router.get('/my', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const driver = await Driver.findOne({ userId }).exec();

    const orFilters: Record<string, any>[] = [
      { passengerUserId: userId },
      { acceptedDriverUserId: userId },
    ];
    if (driver) {
      orFilters.push({ targetDriverId: driver._id });
    }

    const rides = await Ride.find({ $or: orFilters })
      .sort({ createdAt: -1 })
      .limit(30)
      .exec();

    sendSuccess(res, { rides }, 'Ride history retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve ride history.');
  }
});

/**
 * GET /api/v1/rides/:rideId/messages
 * Returns persisted chat messages for a ride after verifying participant authorization.
 */
router.get('/:rideId/messages', async (req: Request, res: Response): Promise<void> => {
  try {
    const { rideId } = req.params;
    const userId = req.user!.id;

    const ride = await Ride.findOne({ rideId }).exec();
    if (!ride) {
      sendNotFound(res, 'Ride not found.');
      return;
    }

    const driver = await Driver.findOne({ userId }).exec();
    const isPassenger = ride.passengerUserId.toString() === userId;
    const isAcceptedDriver = Boolean(
      ride.acceptedDriverUserId && ride.acceptedDriverUserId.toString() === userId
    );
    const isTargetedDriver = Boolean(
      ride.targetDriverId && driver && ride.targetDriverId.toString() === driver._id.toString()
    );

    if (!isPassenger && !isAcceptedDriver && !isTargetedDriver) {
      sendForbidden(res, 'You are not authorized to view messages for this ride.');
      return;
    }

    const docs = await ChatMessage.find({ rideId }).sort({ createdAt: 1 }).limit(200).exec();
    const messages = docs.map((m) => ({
      id: m._id.toString(),
      rideId: m.rideId,
      senderId: m.senderId.toString(),
      senderName: m.senderName,
      senderRole: m.senderRole,
      text: m.text,
      timestamp: (m.createdAt || new Date()).toISOString(),
    }));

    sendSuccess(res, { messages }, 'Messages retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve ride messages.');
  }
});

/**
 * POST /api/v1/rides/:rideId/rate
 * Passenger submits a 1-5 star rating & review for a completed ride.
 */
router.post('/:rideId/rate', async (req: Request, res: Response): Promise<void> => {
  try {
    const { rideId } = req.params;
    const schema = z.object({
      rating: z.number().int().min(1).max(5),
      review: z.string().trim().max(500).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error.errors[0]?.message || 'Invalid rating input');
      return;
    }

    const ride = await Ride.findOne({ rideId }).exec();
    if (!ride) {
      sendNotFound(res, 'Ride not found.');
      return;
    }

    if (ride.passengerUserId.toString() !== req.user!.id) {
      sendForbidden(res, 'Only the passenger on this ride can submit a rating.');
      return;
    }

    ride.rating = parsed.data.rating;
    if (parsed.data.review !== undefined) {
      ride.review = parsed.data.review;
    }
    await ride.save();

    sendSuccess(res, { ride }, 'Thank you for rating your ride.');
  } catch (error: any) {
    sendServerError(res, 'Failed to submit rating.');
  }
});

export default router;
