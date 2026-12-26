/**
 * Socket.IO Server Initialization & Authentication Middleware.
 *
 * Requirements:
 * - Enforce JWT authentication on every socket connection.
 * - Reject invalid, expired, or revoked tokens.
 * - Reject suspended or deactivated user accounts.
 * - Automatically join verified drivers to their isolated private alert room: "driver:<driverId>".
 * - Attach authenticated identity to socket.data.user.
 * - Support horizontal multi-instance scaling via @socket.io/redis-adapter when REDIS_URL is configured.
 * - Enforce strict production CORS restrictions (forbid wildcard '*').
 */
import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { TokenService } from '../services/tokenService';
import { User } from '../models/User';
import { Driver } from '../models/Driver';
import { config } from '../config';
import { RealtimeBroadcaster } from './broadcaster';
import { registerSocketHandlers } from './handlers';

let ioInstance: SocketIOServer | null = null;
let redisPubClient: Redis | null = null;
let redisSubClient: Redis | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins =
    config.corsOrigins.length > 0
      ? config.corsOrigins
      : config.env === 'production'
      ? []
      : ['http://localhost:3000', 'http://localhost:5173'];

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);

        // In production, strictly reject any wildcard configuration
        if (config.env === 'production' && (origin === '*' || allowedOrigins.includes('*'))) {
          return callback(new Error('CORS policy: Wildcard origin is not permitted in production'));
        }

        if (allowedOrigins.indexOf(origin) !== -1 || (config.env !== 'production' && allowedOrigins.includes('*'))) {
          return callback(null, true);
        }

        return callback(new Error('CORS policy: This origin is not allowed for WebSockets'));
      },
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  // Attach Redis adapter if REDIS_URL is configured
  if (config.redisUrl) {
    try {
      redisPubClient = new Redis(config.redisUrl);
      redisSubClient = redisPubClient.duplicate();
      io.adapter(createAdapter(redisPubClient, redisSubClient));
      if (config.env !== 'test') {
        console.log('✅ Socket.IO Redis Adapter initialized successfully for multi-instance scaling.');
      }
    } catch (err: any) {
      console.error('❌ Failed to initialize Redis Adapter for Socket.IO:', err.message);
    }
  } else if (config.env === 'production') {
    console.log('ℹ️ Running Socket.IO in single-instance mode (In-Memory Adapter). Set REDIS_URL for cluster scaling.');
  }

  // ─── Socket Authentication Middleware ────────────────────────────────────────

  io.use(async (socket: Socket, next) => {
    try {
      // Extract token from handshake auth or Authorization header
      let token = socket.handshake.auth?.token;
      if (!token && socket.handshake.headers.authorization) {
        const header = socket.handshake.headers.authorization;
        if (header.startsWith('Bearer ')) {
          token = header.split(' ')[1];
        }
      }

      if (!token) {
        return next(new Error('Authentication required. Missing Bearer token.'));
      }

      // Verify JWT signature and expiration
      let payload;
      try {
        payload = TokenService.verifyAccessToken(token);
      } catch (err: any) {
        const isExpired = err.name === 'TokenExpiredError';
        return next(new Error(isExpired ? 'Access token expired.' : 'Invalid access token.'));
      }

      // Verify user account exists and is active
      const user = await User.findById(payload.sub).exec();
      if (!user) {
        return next(new Error('User account no longer exists.'));
      }

      if (!user.isActive) {
        return next(new Error('User account is suspended or deactivated.'));
      }

      // Attach user identity to socket data
      socket.data.user = {
        id: user._id.toString(),
        name: user.name,
        phoneNumber: user.phoneNumber,
        role: user.role,
        isPhoneVerified: user.isPhoneVerified,
        isActive: user.isActive,
      };

      // Check if user has an associated driver profile
      const driver = await Driver.findOne({ userId: user._id }).exec();
      if (driver) {
        socket.data.driver = {
          id: driver._id.toString(),
          verificationStatus: driver.verificationStatus,
          dutyStatus: driver.dutyStatus,
        };
        // Automatically join driver to their secure private room for route-aware alerts
        socket.join(`driver:${driver._id.toString()}`);
      }

      next();
    } catch (err: any) {
      next(new Error('Authentication failed due to an internal error.'));
    }
  });

  // ─── Connection Lifecycle ───────────────────────────────────────────────────

  io.on('connection', (socket: Socket) => {
    // Register inbound message handlers
    registerSocketHandlers(socket);

    socket.on('disconnect', (_reason) => {
      // Socket.IO automatically leaves rooms on disconnect
    });
  });

  // Initialize broadcaster with this io server
  RealtimeBroadcaster.init(io);
  ioInstance = io;

  return io;
}

export function getSocketIO(): SocketIOServer | null {
  return ioInstance;
}

export async function closeSocketServer(): Promise<void> {
  if (redisPubClient) {
    await redisPubClient.quit().catch(() => {});
    redisPubClient = null;
  }
  if (redisSubClient) {
    await redisSubClient.quit().catch(() => {});
    redisSubClient = null;
  }
  if (ioInstance) {
    await new Promise<void>((resolve) => ioInstance!.close(() => resolve()));
    ioInstance = null;
  }
}
