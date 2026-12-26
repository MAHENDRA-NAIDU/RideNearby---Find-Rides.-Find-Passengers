/**
 * Vehicle Routes — Vehicle registration and management for drivers.
 *
 * POST  /api/v1/vehicles/register        — Register a vehicle (driver only)
 * GET   /api/v1/vehicles/me              — List own vehicles
 * PATCH /api/v1/vehicles/:vehicleId      — Update own vehicle
 */
import { Router, Request, Response } from 'express';
import { authenticate, requireVerifiedIdentity } from '../middleware/auth';
import { DriverService } from '../services/driverService';
import { VehicleService } from '../services/vehicleService';
import { CloudinaryService } from '../services/cloudinaryService';
import {
  RegisterVehicleSchema,
  UpdateVehicleSchema,
} from '../validation/driver';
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

// All vehicle routes require authentication and verified phone or email
router.use(authenticate);
router.use(requireVerifiedIdentity);

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

/**
 * POST /api/v1/vehicles/register
 * Register a new vehicle for the authenticated driver.
 */
router.post('/register', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    // Confirm caller has a driver profile
    const driverProfile = await DriverService.getDriverProfile(userId);
    if (!driverProfile) {
      sendNotFound(
        res,
        'No driver profile found. Register as a driver before adding a vehicle.'
      );
      return;
    }

    const parseResult = RegisterVehicleSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
      return;
    }

    const uploadIfPresent = async (val: string | undefined, prefix: string): Promise<string | null> => {
      if (!val) return null;
      if (val.startsWith('https://') || val.startsWith('http://')) return val;
      return CloudinaryService.uploadImage(val, 'ridenearby/vehicles', prefix);
    };

    const [rcPhotoUrl, vehiclePhotoUrl] = await Promise.all([
      uploadIfPresent(parseResult.data.rcPhotoDataUrl, `rc_${driverProfile.id}`),
      uploadIfPresent(parseResult.data.vehiclePhotoDataUrl, `veh_${driverProfile.id}`),
    ]);

    const vehicle = await VehicleService.registerVehicle({
      driverId: driverProfile.id,
      vehicleType: parseResult.data.vehicleType,
      registrationNumber: parseResult.data.registrationNumber,
      capacity: parseResult.data.capacity,
      rcPhotoUrl,
      vehiclePhotoUrl,
    });

    sendCreated(
      res,
      { vehicle },
      'Vehicle registered successfully. Pending admin verification.'
    );
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to register vehicle.');
    }
  }
});

/**
 * GET /api/v1/vehicles/me
 * List all vehicles belonging to the authenticated driver.
 */
router.get('/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    const driverProfile = await DriverService.getDriverProfile(userId);
    if (!driverProfile) {
      sendNotFound(res, 'No driver profile found.');
      return;
    }

    const vehicles = await VehicleService.getDriverVehicles(driverProfile.id);
    sendSuccess(res, { vehicles, total: vehicles.length }, 'Vehicles retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve vehicles.');
  }
});

/**
 * PATCH /api/v1/vehicles/:vehicleId
 * Update an owned vehicle (type, capacity, active status).
 * Cannot change registration number. Cannot self-verify.
 */
router.patch('/:vehicleId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { vehicleId } = req.params;
    if (!isValidObjectId(vehicleId)) {
      sendValidationError(res, 'Invalid vehicle ID format.');
      return;
    }

    const userId = req.user!.id;
    const driverProfile = await DriverService.getDriverProfile(userId);
    if (!driverProfile) {
      sendNotFound(res, 'No driver profile found.');
      return;
    }

    const parseResult = UpdateVehicleSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
      return;
    }

    const vehicle = await VehicleService.updateVehicle(
      vehicleId,
      driverProfile.id,
      parseResult.data
    );

    if (!vehicle) {
      sendNotFound(res, 'Vehicle not found.');
      return;
    }

    sendSuccess(res, { vehicle }, 'Vehicle updated successfully');
  } catch (error: any) {
    if (error.message?.startsWith('FORBIDDEN:')) {
      sendForbidden(res, error.message.replace('FORBIDDEN: ', ''));
    } else {
      sendServerError(res, 'Failed to update vehicle.');
    }
  }
});

export default router;

