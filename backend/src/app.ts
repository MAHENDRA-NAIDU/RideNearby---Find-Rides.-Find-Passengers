import crypto from 'crypto';
import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config } from './config';
import authRouter from './routes/auth';
import townRouter from './routes/towns';
import routeRouter from './routes/routes';
import driverRouter from './routes/drivers';
import vehicleRouter from './routes/vehicles';
import adminRouter from './routes/admin';
import locationRouter from './routes/locations';
import pinRouter from './routes/pins';
import reportRouter from './routes/reports';
import rideRouter from './routes/rides';
import { authenticate } from './middleware/auth';
import { publicDiscoveryRateLimiter } from './middleware/rateLimiter';
import { User } from './models/User';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { CloudinaryService } from './services/cloudinaryService';

const app: Express = express();

// Trust reverse proxy (AWS ALB/ELB, Render, Railway, Nginx)
app.set('trust proxy', 1);

// Security Middleware (Helmet sets HTTP headers: HSTS, X-Content-Type-Options, etc.)
app.use(helmet());

// CORS Configuration
const allowedOrigins =
  config.env === 'production'
    ? config.corsOrigins
    : Array.from(
        new Set([
          ...config.corsOrigins,
          'http://localhost:3000',
          'http://localhost:5173',
          'http://localhost:5174',
          'http://127.0.0.1:5173',
          'http://127.0.0.1:5174',
        ])
      );

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile applications, native apps, server-to-server)
      if (!origin) return callback(null, true);

      // In production, strictly reject any wildcard configuration
      if (config.env === 'production' && (origin === '*' || allowedOrigins.includes('*'))) {
        return callback(new Error('CORS policy: Wildcard origin is not permitted in production'));
      }

      // Check against explicit allowlist (or wildcard in non-production environments)
      if (allowedOrigins.indexOf(origin) !== -1 || (config.env !== 'production' && allowedOrigins.includes('*'))) {
        return callback(null, true);
      }

      return callback(new Error('CORS policy: This origin is not allowed'));
    },
    credentials: true,
  })
);

// Body Parsing Middleware with size limits (5mb allows compressed avatar image uploads)
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Request ID & Structured Access Logging Middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
  res.setHeader('X-Request-Id', requestId);

  if (config.env !== 'test') {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path === '/health') return;
      const durationMs = Date.now() - start;
      if (config.env === 'production') {
        console.log(
          JSON.stringify({
            level: res.statusCode >= 500 ? 'error' : 'info',
            requestId,
            method: req.method,
            path: req.originalUrl,
            statusCode: res.statusCode,
            durationMs,
            timestamp: new Date().toISOString(),
          })
        );
      }
    });
  }
  next();
});

// Health Check Endpoint (Liveness probe)
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    environment: config.env,
  });
});

// Database Readiness Check Endpoint (Readiness probe)
app.get('/health/ready', (_req: Request, res: Response) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  if (!isDbConnected) {
    res.status(503).json({
      status: 'error',
      message: 'Database connection is not ready',
      database: 'disconnected',
    });
    return;
  }
  res.status(200).json({
    status: 'ready',
    database: 'connected',
    timestamp: new Date().toISOString(),
  });
});

// Authentication Routes
app.use('/api/v1/auth', authRouter);

// Current User Profile Endpoint
app.get('/api/v1/me', authenticate, (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
});

// Update Current User Profile (Name, Username, Avatar URL)
app.patch('/api/v1/me', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const UpdateProfileSchema = z.object({
      name: z
        .string()
        .trim()
        .min(2, 'Name must be at least 2 characters')
        .max(100, 'Name cannot exceed 100 characters')
        .optional(),
      username: z
        .string()
        .trim()
        .toLowerCase()
        .min(3, 'Username must be at least 3 characters')
        .max(30, 'Username cannot exceed 30 characters')
        .regex(/^[a-z0-9_.]+$/, 'Username can only contain lowercase letters, numbers, _ and .')
        .optional(),
      avatarUrl: z.string().trim().max(500000).optional(),
    });

    const parseResult = UpdateProfileSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid profile data',
      });
      return;
    }

    const updates: Record<string, any> = {};
    if (parseResult.data.name !== undefined) updates.name = parseResult.data.name;
    if (parseResult.data.avatarUrl !== undefined) updates.avatarUrl = parseResult.data.avatarUrl;

    if (parseResult.data.username !== undefined) {
      const existing = await User.findOne({
        username: parseResult.data.username,
        _id: { $ne: req.user!.id },
      }).exec();
      if (existing) {
        res.status(409).json({
          success: false,
          error: 'This username is already taken. Please choose another.',
        });
        return;
      }
      updates.username = parseResult.data.username;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user!.id,
      { $set: updates },
      { new: true }
    )
      .select('+passwordHash')
      .exec();

    if (!updatedUser) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: {
          id: updatedUser._id.toString(),
          name: updatedUser.name,
          username: updatedUser.username,
          email: updatedUser.email,
          avatarUrl: updatedUser.avatarUrl,
          phoneNumber: updatedUser.phoneNumber,
          role: updatedUser.role,
          isPhoneVerified: updatedUser.isPhoneVerified,
          isEmailVerified: updatedUser.isEmailVerified,
          hasPassword: Boolean(updatedUser.passwordHash),
          isActive: updatedUser.isActive,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to update profile.',
    });
  }
});

// Upload Profile Photo (Cloudinary in production, validated data URL fallback in dev)
app.post('/api/v1/me/photo', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const PhotoSchema = z.object({
      imageDataUrl: z.string().min(20, 'Please select a valid image'),
    });
    const parseResult = PhotoSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid image payload',
      });
      return;
    }

    const uploadedUrl = await CloudinaryService.uploadProfilePhoto(
      parseResult.data.imageDataUrl,
      req.user!.id
    );

    const updatedUser = await User.findByIdAndUpdate(
      req.user!.id,
      { $set: { avatarUrl: uploadedUrl } },
      { new: true }
    )
      .select('+passwordHash')
      .exec();

    if (!updatedUser) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Profile photo updated successfully',
      data: {
        avatarUrl: uploadedUrl,
        user: {
          id: updatedUser._id.toString(),
          name: updatedUser.name,
          username: updatedUser.username,
          email: updatedUser.email,
          avatarUrl: updatedUser.avatarUrl,
          phoneNumber: updatedUser.phoneNumber,
          role: updatedUser.role,
          isPhoneVerified: updatedUser.isPhoneVerified,
          isEmailVerified: updatedUser.isEmailVerified,
          hasPassword: Boolean(updatedUser.passwordHash),
          isActive: updatedUser.isActive,
        },
      },
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: error?.message || 'Failed to upload profile photo.',
    });
  }
});

// Set or Change Account Password
app.patch('/api/v1/me/password', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const PasswordSchema = z.object({
      currentPassword: z.string().optional(),
      newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
    });

    const parseResult = PasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Invalid password input',
      });
      return;
    }

    const user = await User.findById(req.user!.id).select('+passwordHash').exec();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    if (user.passwordHash) {
      if (!parseResult.data.currentPassword) {
        res.status(400).json({ success: false, error: 'Current password is required.' });
        return;
      }
      const isMatch = await bcrypt.compare(parseResult.data.currentPassword, user.passwordHash);
      if (!isMatch) {
        res.status(400).json({ success: false, error: 'Current password is incorrect.' });
        return;
      }
    }

    user.passwordHash = await bcrypt.hash(parseResult.data.newPassword, 10);
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to update password.',
    });
  }
});

// ── Core Business & Discovery APIs ──────────────────────────────────────────

// Town public routes & admin routes
app.use('/api/v1/towns', publicDiscoveryRateLimiter, townRouter);

// Route public routes & admin routes
app.use('/api/v1/routes', publicDiscoveryRateLimiter, routeRouter);

// Driver routes: /api/v1/drivers/*
app.use('/api/v1/drivers', driverRouter);

// Vehicle routes: /api/v1/vehicles/*
app.use('/api/v1/vehicles', vehicleRouter);

// Admin routes: /api/v1/admin/drivers/*, /api/v1/admin/vehicles/*
app.use('/api/v1/admin', adminRouter);

// Live GPS Location routes: /api/v1/locations/*
app.use('/api/v1/locations', locationRouter);

// Waiting Pin routes: /api/v1/pins/*
app.use('/api/v1/pins', pinRouter);

// Incident & Safety Report routes: /api/v1/reports/*
app.use('/api/v1/reports', reportRouter);

// Ride & Chat History routes: /api/v1/rides/*
app.use('/api/v1/rides', rideRouter);

// API Info
app.get('/api/v1', (_req: Request, res: Response) => {
  res.status(200).json({
    message: 'RideNearby API v1 is running',
    version: '1.0.0',
    milestones: [
      'foundation',
      'models',
      'auth',
      'towns-routes-drivers-vehicles',
      'live-tracking-and-waiting-pins',
      'realtime-integration',
      'production-readiness-and-hardening',
    ],
  });
});

// 404 Not Found Middleware
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
  });
});

// Global Error Handler Middleware
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (config.env !== 'test') {
    console.error('Unhandled Error:', err.message);
  }

  if (err.message && err.message.includes('CORS policy')) {
    res.status(403).json({
      success: false,
      error: err.message,
    });
    return;
  }

  res.status(500).json({
    success: false,
    error: config.env === 'production' ? 'Internal server error' : err.message,
  });
});

export default app;
