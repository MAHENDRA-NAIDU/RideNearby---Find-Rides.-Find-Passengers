import dns from 'dns';
import http from 'http';
import mongoose from 'mongoose';
import app from './app';
import { config } from './config';
import { initSocketServer, closeSocketServer, RealtimeBroadcaster } from './realtime';
import { WaitingPinRepository } from './repositories/WaitingPinRepository';
import {
  User,
  Driver,
  Vehicle,
  Town,
  Route,
  WaitingPin,
  VehicleLocation,
  RefreshToken,
  OtpRecord,
  Report,
  Ride,
  ChatMessage,
} from './models';

const PORT = config.port;

let httpServer: http.Server | null = null;
let pinExpirationInterval: NodeJS.Timeout | null = null;

async function syncDatabaseIndexes(): Promise<void> {
  console.log('Synchronizing MongoDB indexes...');
  await Promise.all([
    User.init(),
    Driver.init(),
    Vehicle.init(),
    Town.init(),
    Route.init(),
    WaitingPin.init(),
    VehicleLocation.init(),
    RefreshToken.init(),
    OtpRecord.init(),
    Report.init(),
    Ride.init(),
    ChatMessage.init(),
  ]);
  console.log('✅ All MongoDB 2dsphere, unique and TTL indexes verified.');
}

async function startServer() {
  try {
    // 0. Enforce production security invariants before connecting to external services
    config.validateProductionSecurity();

    // Work around Windows Node c-ares SRV DNS refusal in local development
    if (config.env !== 'production' && config.mongodbUri.startsWith('mongodb+srv://')) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }

    // 1. Connect to MongoDB
    console.log('Connecting to MongoDB...');
    await mongoose.connect(config.mongodbUri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.log('✅ Connected to MongoDB successfully.');

    // 2. Synchronize production indexes
    await syncDatabaseIndexes();

    // 3. Create HTTP and Socket.IO server
    httpServer = http.createServer(app);
    initSocketServer(httpServer);

    // 4. Start background pin expiration sweep (every 60 seconds)
    pinExpirationInterval = setInterval(async () => {
      try {
        const expiredCount = await WaitingPinRepository.expireOldPins();
        if (expiredCount > 0 && config.env !== 'test') {
          console.log(`[Sweeper] Transitioned ${expiredCount} expired waiting pin(s) to EXPIRED status.`);
        }
      } catch (err: any) {
        console.error('[Sweeper Error] Pin expiration sweep failed:', err.message);
      }
    }, 60 * 1000);
    pinExpirationInterval.unref();

    // 5. Start listening
    httpServer.listen(PORT, () => {
      console.log(`🚀 RideNearby backend server & Socket.IO running on port ${PORT} [${config.env}]`);
    });

    // 6. Graceful Shutdown Handler
    let isShuttingDown = false;
    const shutdown = async (signal: string) => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      console.log(`\nReceived ${signal}. Shutting down gracefully...`);

      if (pinExpirationInterval) {
        clearInterval(pinExpirationInterval);
      }

      // Stop accepting new socket connections and close adapter
      try {
        await closeSocketServer();
        await RealtimeBroadcaster.close();
      } catch (err: any) {
        console.error('Error closing Socket.IO:', err.message);
      }

      // Close HTTP server
      if (httpServer) {
        httpServer.close(async () => {
          console.log('HTTP and WebSocket server stopped.');

          // Close database connections
          try {
            await mongoose.connection.close();
            console.log('MongoDB connection closed.');
          } catch (dbErr: any) {
            console.error('Error closing MongoDB connection:', dbErr.message);
          }

          console.log('Graceful shutdown completed.');
          process.exit(0);
        });
      } else {
        await mongoose.connection.close();
        process.exit(0);
      }

      // Force exit after 10 seconds if shutdown hangs
      setTimeout(() => {
        console.error('Graceful shutdown timed out. Forcing process exit.');
        process.exit(1);
      }, 10000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    process.on('unhandledRejection', (reason: any) => {
      console.error('CRITICAL: Unhandled Rejection:', reason);
    });

    process.on('uncaughtException', (err: Error) => {
      console.error('FATAL: Uncaught Exception:', err.message, err.stack);
      shutdown('uncaughtException');
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

export default app;
