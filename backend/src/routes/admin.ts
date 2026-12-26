/**
 * Admin Routes — Driver and vehicle verification/rejection endpoints.
 *
 * All routes require ADMIN role.
 *
 * Drivers:
 *   GET  /api/v1/admin/drivers               — List all drivers (with ?status= filter)
 *   GET  /api/v1/admin/drivers/:driverId     — Get single driver with user info
 *   POST /api/v1/admin/drivers/:driverId/verify  — Verify a driver (promotes User.role to DRIVER)
 *   POST /api/v1/admin/drivers/:driverId/reject  — Reject a driver application
 *
 * Vehicles:
 *   GET  /api/v1/admin/vehicles               — List all vehicles (with ?status= filter)
 *   GET  /api/v1/admin/vehicles/:vehicleId    — Get single vehicle
 *   POST /api/v1/admin/vehicles/:vehicleId/verify  — Verify a vehicle
 *   POST /api/v1/admin/vehicles/:vehicleId/reject  — Reject a vehicle
 */
import { Router, Request, Response } from 'express';
import { authenticate, authorizeRoles } from '../middleware/auth';
import { DriverService } from '../services/driverService';
import { VehicleService } from '../services/vehicleService';
import {
  AdminVerifyDriverSchema,
  AdminRejectDriverSchema,
  AdminVerifyVehicleSchema,
  AdminRejectVehicleSchema,
} from '../validation/driver';
import {
  sendSuccess,
  sendNotFound,
  sendValidationError,
  sendConflict,
  sendServerError,
} from '../utils/response';
import mongoose from 'mongoose';
import { Ride } from '../models/Ride';
import { User } from '../models/User';
import { Driver } from '../models/Driver';
import { Vehicle } from '../models/Vehicle';
import { VehicleLocation } from '../models/VehicleLocation';
import { Report } from '../models/Report';
import { TokenService } from '../services/tokenService';
import { z } from 'zod';

const router = Router();

// All admin routes require authentication + ADMIN role
router.use(authenticate);
router.use(authorizeRoles('ADMIN'));

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

// ─── Driver Management ────────────────────────────────────────────────────────

/**
 * GET /api/v1/admin/drivers
 * List all driver profiles. Supports ?status=PENDING|VERIFIED|REJECTED and pagination.
 */
router.get('/drivers', async (req: Request, res: Response): Promise<void> => {
  try {
    const status = req.query.status as string | undefined;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));

    const validStatuses = ['PENDING', 'VERIFIED', 'REJECTED'];
    if (status && !validStatuses.includes(status)) {
      sendValidationError(res, `Status must be one of: ${validStatuses.join(', ')}`);
      return;
    }

    const result = await DriverService.adminListDrivers(status, page, limit);
    sendSuccess(res, result, 'Drivers retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve drivers.');
  }
});

/**
 * GET /api/v1/admin/drivers/:driverId
 * Get a single driver profile with associated user info.
 */
router.get('/drivers/:driverId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { driverId } = req.params;
    if (!isValidObjectId(driverId)) {
      sendValidationError(res, 'Invalid driver ID format.');
      return;
    }

    const driver = await DriverService.adminGetDriver(driverId);
    if (!driver) {
      sendNotFound(res, 'Driver not found.');
      return;
    }

    sendSuccess(res, { driver }, 'Driver retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve driver.');
  }
});

/**
 * POST /api/v1/admin/drivers/:driverId/verify
 * Verify a driver application. Promotes User.role to DRIVER.
 */
router.post('/drivers/:driverId/verify', async (req: Request, res: Response): Promise<void> => {
  try {
    const { driverId } = req.params;
    if (!isValidObjectId(driverId)) {
      sendValidationError(res, 'Invalid driver ID format.');
      return;
    }

    const parseResult = AdminVerifyDriverSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
      return;
    }

    const adminId = req.user!.id;
    const driver = await DriverService.verifyDriver(driverId, adminId, parseResult.data.notes);
    if (!driver) {
      sendNotFound(res, 'Driver not found.');
      return;
    }

    sendSuccess(res, { driver }, 'Driver verified successfully. User role promoted to DRIVER.');
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to verify driver.');
    }
  }
});

/**
 * POST /api/v1/admin/drivers/:driverId/reject
 * Reject a driver application. Requires a rejection reason.
 */
router.post('/drivers/:driverId/reject', async (req: Request, res: Response): Promise<void> => {
  try {
    const { driverId } = req.params;
    if (!isValidObjectId(driverId)) {
      sendValidationError(res, 'Invalid driver ID format.');
      return;
    }

    const parseResult = AdminRejectDriverSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Rejection reason is required');
      return;
    }

    const adminId = req.user!.id;
    const driver = await DriverService.rejectDriver(
      driverId,
      adminId,
      parseResult.data.reason
    );
    if (!driver) {
      sendNotFound(res, 'Driver not found.');
      return;
    }

    sendSuccess(res, { driver }, 'Driver application rejected.');
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to reject driver.');
    }
  }
});

// ─── Vehicle Management ───────────────────────────────────────────────────────

/**
 * GET /api/v1/admin/vehicles
 * List all vehicles. Supports ?status=PENDING|VERIFIED|REJECTED and pagination.
 */
router.get('/vehicles', async (req: Request, res: Response): Promise<void> => {
  try {
    const status = req.query.status as string | undefined;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));

    const validStatuses = ['PENDING', 'VERIFIED', 'REJECTED'];
    if (status && !validStatuses.includes(status)) {
      sendValidationError(res, `Status must be one of: ${validStatuses.join(', ')}`);
      return;
    }

    const result = await VehicleService.adminListVehicles(status, page, limit);
    sendSuccess(res, result, 'Vehicles retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve vehicles.');
  }
});

/**
 * GET /api/v1/admin/vehicles/:vehicleId
 * Get a single vehicle by ID.
 */
router.get('/vehicles/:vehicleId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { vehicleId } = req.params;
    if (!isValidObjectId(vehicleId)) {
      sendValidationError(res, 'Invalid vehicle ID format.');
      return;
    }

    const vehicle = await VehicleService.getVehicleById(vehicleId);
    if (!vehicle) {
      sendNotFound(res, 'Vehicle not found.');
      return;
    }

    sendSuccess(res, { vehicle }, 'Vehicle retrieved successfully');
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve vehicle.');
  }
});

/**
 * POST /api/v1/admin/vehicles/:vehicleId/verify
 * Verify a vehicle.
 */
router.post('/vehicles/:vehicleId/verify', async (req: Request, res: Response): Promise<void> => {
  try {
    const { vehicleId } = req.params;
    if (!isValidObjectId(vehicleId)) {
      sendValidationError(res, 'Invalid vehicle ID format.');
      return;
    }

    const parseResult = AdminVerifyVehicleSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Invalid input');
      return;
    }

    const adminId = req.user!.id;
    const vehicle = await VehicleService.verifyVehicle(vehicleId, adminId, parseResult.data.notes);
    if (!vehicle) {
      sendNotFound(res, 'Vehicle not found.');
      return;
    }

    sendSuccess(res, { vehicle }, 'Vehicle verified successfully.');
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to verify vehicle.');
    }
  }
});

/**
 * POST /api/v1/admin/vehicles/:vehicleId/reject
 * Reject a vehicle. Requires a rejection reason.
 */
router.post('/vehicles/:vehicleId/reject', async (req: Request, res: Response): Promise<void> => {
  try {
    const { vehicleId } = req.params;
    if (!isValidObjectId(vehicleId)) {
      sendValidationError(res, 'Invalid vehicle ID format.');
      return;
    }

    const parseResult = AdminRejectVehicleSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error.errors[0]?.message || 'Rejection reason is required');
      return;
    }

    const adminId = req.user!.id;
    const vehicle = await VehicleService.rejectVehicle(
      vehicleId,
      adminId,
      parseResult.data.reason
    );
    if (!vehicle) {
      sendNotFound(res, 'Vehicle not found.');
      return;
    }

    sendSuccess(res, { vehicle }, 'Vehicle rejected.');
  } catch (error: any) {
    if (error.message?.startsWith('CONFLICT:')) {
      sendConflict(res, error.message.replace('CONFLICT: ', ''));
    } else {
      sendServerError(res, 'Failed to reject vehicle.');
    }
  }
});

// ─── Operations Analytics ─────────────────────────────────────────────────────

/**
 * GET /api/v1/admin/analytics
 * Real-time platform metrics across users, fleet, rides, and safety reports.
 */
router.get('/analytics', async (_req: Request, res: Response): Promise<void> => {
  try {
    const [
      totalUsers,
      passengerCount,
      driverUserCount,
      suspendedUsers,
      onDutyDrivers,
      onlineVehicles,
      totalRides,
      activeRides,
      completedRides,
      cancelledRides,
      ratingAgg,
      openReports,
      totalReports,
    ] = await Promise.all([
      User.countDocuments({}).exec(),
      User.countDocuments({ role: 'PASSENGER' }).exec(),
      User.countDocuments({ role: 'DRIVER' }).exec(),
      User.countDocuments({ isActive: false }).exec(),
      Driver.countDocuments({ dutyStatus: 'ON_DUTY', verificationStatus: 'VERIFIED' }).exec(),
      VehicleLocation.countDocuments({ isOnline: true }).exec(),
      Ride.countDocuments({}).exec(),
      Ride.countDocuments({ status: { $in: ['REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_TRANSIT'] } }).exec(),
      Ride.countDocuments({ status: 'COMPLETED' }).exec(),
      Ride.countDocuments({ status: 'CANCELLED' }).exec(),
      Ride.aggregate([
        { $match: { rating: { $gte: 1 } } },
        { $group: { _id: null, avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]).exec(),
      Report.countDocuments({ status: { $in: ['OPEN', 'UNDER_REVIEW'] } }).exec(),
      Report.countDocuments({}).exec(),
    ]);

    const avgRating =
      ratingAgg.length > 0 && typeof ratingAgg[0].avgRating === 'number'
        ? Number(ratingAgg[0].avgRating.toFixed(2))
        : null;

    sendSuccess(
      res,
      {
        analytics: {
          users: {
            total: totalUsers,
            passengers: passengerCount,
            drivers: driverUserCount,
            suspended: suspendedUsers,
          },
          fleet: {
            onDutyDrivers,
            onlineVehicles,
          },
          rides: {
            total: totalRides,
            active: activeRides,
            completed: completedRides,
            cancelled: cancelledRides,
            averageRating: avgRating,
            ratingCount: ratingAgg[0]?.count || 0,
          },
          reports: {
            open: openReports,
            total: totalReports,
          },
        },
      },
      'Analytics retrieved successfully'
    );
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve analytics.');
  }
});

// ─── Live Trips & Ride History ────────────────────────────────────────────────

/**
 * GET /api/v1/admin/rides
 * List rides across the platform with optional ?status= and ?search= filters.
 */
router.get('/rides', async (req: Request, res: Response): Promise<void> => {
  try {
    const status = (req.query.status as string | undefined)?.toUpperCase();
    const search = (req.query.search as string | undefined)?.trim();
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    const validStatuses = [
      'REQUESTED',
      'ACCEPTED',
      'ARRIVED',
      'IN_TRANSIT',
      'COMPLETED',
      'DECLINED',
      'CANCELLED',
    ];
    if (status && status !== 'ALL') {
      if (status === 'ACTIVE') {
        filter.status = { $in: ['REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_TRANSIT'] };
      } else if (validStatuses.includes(status)) {
        filter.status = status;
      } else {
        sendValidationError(res, 'Invalid ride status filter.');
        return;
      }
    }

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { rideId: regex },
        { passengerName: regex },
        { driverName: regex },
        { vehicleReg: regex },
        { 'pickup.address': regex },
        { 'dropoff.address': regex },
      ];
    }

    const [rides, total] = await Promise.all([
      Ride.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean().exec(),
      Ride.countDocuments(filter).exec(),
    ]);

    sendSuccess(
      res,
      {
        rides: rides.map((r) => ({ ...r, id: r._id.toString() })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      'Rides retrieved successfully'
    );
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve rides.');
  }
});

/**
 * POST /api/v1/admin/rides/:rideId/cancel
 * Emergency trip intervention by an administrator.
 */
router.post('/rides/:rideId/cancel', async (req: Request, res: Response): Promise<void> => {
  try {
    const { rideId } = req.params;
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length >= 3
        ? req.body.reason.trim().slice(0, 300)
        : 'Cancelled by administrator';

    const ride = await Ride.findOne({ rideId }).exec();
    if (!ride) {
      sendNotFound(res, 'Ride not found.');
      return;
    }

    if (ride.status === 'COMPLETED' || ride.status === 'CANCELLED') {
      sendConflict(res, `Ride is already ${ride.status}.`);
      return;
    }

    ride.status = 'CANCELLED';
    ride.cancelReason = reason;
    await ride.save();

    sendSuccess(res, { ride }, 'Ride cancelled by administrator.');
  } catch (error: any) {
    sendServerError(res, 'Failed to cancel ride.');
  }
});

// ─── User Account Management ──────────────────────────────────────────────────

/**
 * GET /api/v1/admin/users
 * List platform users with optional ?role= and ?search= filters.
 */
router.get('/users', async (req: Request, res: Response): Promise<void> => {
  try {
    const role = (req.query.role as string | undefined)?.toUpperCase();
    const search = (req.query.search as string | undefined)?.trim();
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (role && role !== 'ALL') {
      if (!['PASSENGER', 'DRIVER', 'ADMIN'].includes(role)) {
        sendValidationError(res, 'Role must be PASSENGER, DRIVER, or ADMIN.');
        return;
      }
      filter.role = role;
    }

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: regex },
        { email: regex },
        { username: regex },
        { phoneNumber: regex },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      User.countDocuments(filter).exec(),
    ]);

    sendSuccess(
      res,
      {
        users: users.map((u) => ({
          id: u._id.toString(),
          name: u.name,
          username: u.username,
          email: u.email,
          phoneNumber: u.phoneNumber || '',
          avatarUrl: u.avatarUrl,
          role: u.role,
          isEmailVerified: u.isEmailVerified,
          isPhoneVerified: u.isPhoneVerified,
          isActive: u.isActive,
          createdAt: u.createdAt,
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      'Users retrieved successfully'
    );
  } catch (error: any) {
    sendServerError(res, 'Failed to retrieve users.');
  }
});

/**
 * PATCH /api/v1/admin/users/:userId/status
 * Suspend or reactivate a user account.
 */
router.patch('/users/:userId/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    if (!isValidObjectId(userId)) {
      sendValidationError(res, 'Invalid user ID format.');
      return;
    }

    if (userId === req.user!.id) {
      sendValidationError(res, 'You cannot suspend your own administrator account.');
      return;
    }

    const parseResult = z.object({ isActive: z.boolean() }).safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, 'isActive boolean is required.');
      return;
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: { isActive: parseResult.data.isActive } },
      { new: true }
    )
      .select('-passwordHash')
      .exec();

    if (!user) {
      sendNotFound(res, 'User not found.');
      return;
    }

    if (!parseResult.data.isActive) {
      await TokenService.revokeAllUserTokens(userId);
    }

    sendSuccess(
      res,
      {
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          username: user.username,
          phoneNumber: user.phoneNumber || '',
          role: user.role,
          isActive: user.isActive,
        },
      },
      parseResult.data.isActive ? 'User account activated.' : 'User account suspended.'
    );
  } catch (error: any) {
    sendServerError(res, 'Failed to update user status.');
  }
});

export default router;

