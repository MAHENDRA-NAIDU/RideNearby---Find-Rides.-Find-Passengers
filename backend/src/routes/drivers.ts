/**
 * Driver Routes — Driver registration, duty management and route selection.
 *
 * POST   /api/v1/drivers/register       — Register a driver profile
 * GET    /api/v1/drivers/me             — Get own driver profile
 * PATCH  /api/v1/drivers/me             — Update own driver profile (future fields)
 * POST   /api/v1/drivers/route/select   — Select a route and direction
 * GET    /api/v1/drivers/route/current  — Get currently selected route
 * POST   /api/v1/drivers/duty/start     — Start duty
 * POST   /api/v1/drivers/duty/end       — End duty
 * GET    /api/v1/drivers/duty/status    — Get duty status
 */
import { Router, Request, Response } from 'express';
import { authenticate, requireVerifiedIdentity } from '../middleware/auth';
import { DriverService } from '../services/driverService';
import { CloudinaryService } from '../services/cloudinaryService';
import { Driver } from '../models/Driver';
import { User } from '../models/User';
import { DriverRepository } from '../repositories/DriverRepository';
import { Route } from '../models/Route';
import { RealtimeBroadcaster } from '../realtime';
import {
  RegisterDriverSchema,
  SelectRouteSchema,
  StartDutySchema,
  SubmitDriverKycSchema,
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

const router = Router();

// All driver routes require authentication and verified phone or email
router.use(authenticate);
router.use(requireVerifiedIdentity);

// ─── Driver Profile ───────────────────────────────────────────────────────────

/**
 * POST /api/v1/drivers/register
 * Register a driver profile for the authenticated user.
 * The user's role stays PASSENGER until an admin verifies the profile.
 */
router.post('/register', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const driver = await DriverService.registerDriver(userId);
    sendCreated(
      res,
      { driver },
      'Driver profile created. Pending admin verification before you can start duty.'
    );
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to register driver profile.');
    }
  }
});

/**
 * GET /api/v1/drivers/me
 * Get the authenticated user's driver profile.
 */
router.get('/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const driver = await DriverService.getDriverProfile(userId);
    if (!driver) {
      sendNotFound(res, 'No driver profile found. Register as a driver first.');
      return;
    }
    sendSuccess(res, { driver }, 'Driver profile retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve driver profile.');
  }
});

/**
 * POST /api/v1/drivers/kyc
 * Submit or resubmit driver KYC documents (Driving License + Selfie).
 * Uploads images to Cloudinary and sets verificationStatus to PENDING for admin review.
 */
router.post('/kyc', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const parseResult = SubmitDriverKycSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid KYC details');
      return;
    }

    const normalizedLicense = parseResult.data.licenseNumber.replace(/\s+/g, '').toUpperCase();

    // Prevent duplicate DL numbers across drivers
    const duplicateLicense = await Driver.findOne({
      licenseNumber: normalizedLicense,
      userId: { $ne: userId },
    }).exec();
    if (duplicateLicense) {
      sendConflict(res, 'This Driving License number is already registered to another driver.');
      return;
    }

    const uploadIfDataUrl = async (val: string | undefined, prefix: string): Promise<string | undefined> => {
      if (!val) return undefined;
      if (val.startsWith('https://') || val.startsWith('http://')) return val;
      return CloudinaryService.uploadImage(val, 'ridenearby/kyc', prefix);
    };

    const [licenseFrontUrl, licenseBackUrl, selfieUrl] = await Promise.all([
      uploadIfDataUrl(parseResult.data.licenseFrontDataUrl, `dl_front_${userId}`),
      uploadIfDataUrl(parseResult.data.licenseBackDataUrl, `dl_back_${userId}`),
      uploadIfDataUrl(parseResult.data.selfieDataUrl, `selfie_${userId}`),
    ]);

    let driverDoc = await Driver.findOne({ userId }).exec();
    if (!driverDoc) {
      driverDoc = new Driver({
        userId,
        verificationStatus: 'PENDING',
        dutyStatus: 'OFF_DUTY',
        licenseNumber: normalizedLicense,
        licenseFrontUrl: licenseFrontUrl || null,
        licenseBackUrl: licenseBackUrl || null,
        selfieUrl: selfieUrl || null,
      });
    } else {
      if (driverDoc.verificationStatus === 'VERIFIED' && driverDoc.licenseNumber !== normalizedLicense) {
        // Changing DL after approval requires re-verification
        driverDoc.verificationStatus = 'PENDING';
        driverDoc.dutyStatus = 'OFF_DUTY';
      } else if (driverDoc.verificationStatus === 'REJECTED') {
        driverDoc.verificationStatus = 'PENDING';
        driverDoc.rejectionReason = null;
      }
      driverDoc.licenseNumber = normalizedLicense;
      if (licenseFrontUrl) driverDoc.licenseFrontUrl = licenseFrontUrl;
      if (licenseBackUrl) driverDoc.licenseBackUrl = licenseBackUrl;
      if (selfieUrl) driverDoc.selfieUrl = selfieUrl;
    }

    await driverDoc.save();

    // Sync selfie to user avatar if user has no avatar yet
    if (selfieUrl && !req.user?.avatarUrl) {
      await User.findByIdAndUpdate(userId, { $set: { avatarUrl: selfieUrl } }).exec();
    }

    sendSuccess(
      res,
      { driver: DriverRepository.toDTO(driverDoc) },
      'Driver KYC documents submitted for admin review.'
    );
  } catch (error: any) {
    sendServerError(res, error?.message || 'Failed to submit driver KYC documents.');
  }
});

// ─── Route Selection ──────────────────────────────────────────────────────────

/**
 * POST /api/v1/drivers/route/select
 * Select a route and direction for upcoming duty.
 * Cannot change route while on duty.
 */
router.post('/route/select', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    // First get the driver profile
    const driverProfile = await DriverService.getDriverProfile(userId);
    if (!driverProfile) {
      sendNotFound(res, 'No driver profile found. Register as a driver first.');
      return;
    }

    const parseResult = SelectRouteSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
      return;
    }

    const { routeId, direction } = parseResult.data;
    const driver = await DriverService.selectRoute(driverProfile.id, routeId, direction);
    sendSuccess(res, { driver }, 'Route selected successfully');
  } catch (error: any) {
    if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else if (error.message?.startsWith('FORBIDDEN:')) {
      sendForbidden(res, error.message.replace('FORBIDDEN: ', ''));
    } else if (error.message?.startsWith('VALIDATION_ERROR:')) {
      sendValidationError(res, error.message.replace('VALIDATION_ERROR: ', ''));
    } else {
      sendServerError(res, 'Failed to select route.');
    }
  }
});

/**
 * GET /api/v1/drivers/route/current
 * Get the currently selected route for the authenticated driver.
 */
router.get('/route/current', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const driver = await DriverService.getDriverProfile(userId);
    if (!driver) {
      sendNotFound(res, 'No driver profile found.');
      return;
    }
    sendSuccess(
      res,
      {
        selectedRouteId: driver.selectedRouteId,
        selectedDirection: driver.selectedDirection,
      },
      'Current route retrieved successfully'
    );
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve current route.');
  }
});

// ─── Duty Management ──────────────────────────────────────────────────────────

/**
 * POST /api/v1/drivers/duty/start
 * Start duty. All preconditions must be satisfied.
 */
router.post('/duty/start', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    const driverProfile = await DriverService.getDriverProfile(userId);
    if (!driverProfile) {
      sendNotFound(res, 'No driver profile found. Register as a driver first.');
      return;
    }

    const parseResult = StartDutySchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
      return;
    }

    const { vehicleId } = parseResult.data;
    const dutyState = await DriverService.startDuty(driverProfile.id, vehicleId);
    sendSuccess(res, { dutyState }, 'Duty started successfully');
  } catch (error: any) {
    if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else if (error.message?.startsWith('FORBIDDEN:')) {
      sendForbidden(res, error.message.replace('FORBIDDEN: ', ''));
    } else if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to start duty.');
    }
  }
});

/**
 * POST /api/v1/drivers/duty/end
 * End duty.
 */
router.post('/duty/end', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    const driverProfile = await DriverService.getDriverProfile(userId);
    if (!driverProfile) {
      sendNotFound(res, 'No driver profile found.');
      return;
    }

    const previousVehicleId = driverProfile.activeVehicleId;
    const dutyState = await DriverService.endDuty(driverProfile.id);

    // Broadcast vehicle offline to town room if vehicle was active
    if (previousVehicleId && driverProfile.selectedRouteId) {
      try {
        const route = await Route.findById(driverProfile.selectedRouteId).exec();
        if (route) {
          RealtimeBroadcaster.broadcastVehicleOffline(route.townId.toString(), previousVehicleId);
        }
      } catch {
        // Broadcast non-fatal
      }
    }

    sendSuccess(res, { dutyState }, 'Duty ended successfully');
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else if (error.message?.startsWith('NOT_FOUND:')) {
      sendNotFound(res, error.message.replace('NOT_FOUND: ', ''));
    } else {
      sendServerError(res, 'Failed to end duty.');
    }
  }
});

/**
 * GET /api/v1/drivers/duty/status
 * Get current duty status.
 */
router.get('/duty/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    const driverProfile = await DriverService.getDriverProfile(userId);
    if (!driverProfile) {
      sendNotFound(res, 'No driver profile found.');
      return;
    }

    const dutyState = await DriverService.getDutyStatus(driverProfile.id);
    sendSuccess(res, { dutyState }, 'Duty status retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve duty status.');
  }
});

export default router;

