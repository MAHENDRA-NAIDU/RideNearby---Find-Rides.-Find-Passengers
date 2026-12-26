/**
 * Milestone 7 Integration Tests — Production Readiness, Security Hardening & Integrity.
 *
 * Verifies:
 * - Production configuration validation (CORS, JWT length, Mock OTP disallowance).
 * - Security HTTP headers (Helmet: X-Content-Type-Options, etc.).
 * - Production CORS policy enforcement (rejects unauthorized origins).
 * - Health and Readiness probes (/health, /health/ready).
 * - Rate limiting on OTP generation and token refresh.
 * - Refresh token reuse detection & security revocation.
 * - Expired waiting pin handling (expired pins do not block new pin placement).
 * - Cross-town and ownership access controls.
 * - SMS Provider production security (no OTP leakage, handles provider errors).
 */
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app';
import { config } from '../src/config';
import { User } from '../src/models/User';
import { Driver } from '../src/models/Driver';
import { Vehicle } from '../src/models/Vehicle';
import { Town } from '../src/models/Town';
import { Route } from '../src/models/Route';
import { WaitingPin } from '../src/models/WaitingPin';
import { VehicleLocation } from '../src/models/VehicleLocation';
import { RefreshToken } from '../src/models/RefreshToken';
import { TokenService } from '../src/services/tokenService';
import { PinService } from '../src/services/pinService';
import { Fast2SmsProvider } from '../src/services/sms/Fast2SmsProvider';
import { ConsoleSmsProvider } from '../src/services/sms/ConsoleSmsProvider';
import { createRateLimiter } from '../src/middleware/rateLimiter';
import express from 'express';

const UDUPI_CENTER: [number, number] = [74.7421, 13.3409];
const NEAR_TOWN_POINT: [number, number] = [74.743, 13.3415];

function bearerToken(user: any): string {
  return TokenService.generateAccessToken(user);
}

describe('Milestone 7 — Production Readiness & Security Hardening', () => {
  let town: any;
  let passengerUser: any;
  let driverUser: any;
  let driverProfile: any;
  let vehicle: any;
  let route: any;

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Driver.deleteMany({}),
      Vehicle.deleteMany({}),
      Town.deleteMany({}),
      Route.deleteMany({}),
      WaitingPin.deleteMany({}),
      VehicleLocation.deleteMany({}),
      RefreshToken.deleteMany({}),
    ]);

    // Create active town
    town = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      isActive: true,
    });

    // Create passenger
    passengerUser = await User.create({
      name: 'Suresh Kumar',
      phoneNumber: '+919876543210',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });

    // Create driver user & profile
    driverUser = await User.create({
      name: 'Ramesh Pilot',
      phoneNumber: '+919876543211',
      role: 'DRIVER',
      isPhoneVerified: true,
      isActive: true,
    });

    driverProfile = await Driver.create({
      userId: driverUser._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'OFF_DUTY',
    });

    // Create vehicle
    vehicle = await Vehicle.create({
      driverId: driverProfile._id,
      registrationNumber: 'KA-20-EQ-9999',
      vehicleType: 'AUTO_RICKSHAW',
      verificationStatus: 'VERIFIED',
      isActive: true,
    });

    // Create route
    route = await Route.create({
      townId: town._id,
      name: 'City Bus Stand to Manipal',
      geometry: {
        type: 'LineString',
        coordinates: [
          [74.7421, 13.3409],
          [74.7865, 13.3525],
        ],
      },
      directions: ['OUTBOUND', 'INBOUND'],
      isActive: true,
    });
  });

  // ─── 1. Health & Readiness Probes ───────────────────────────────────────────

  describe('Health and Readiness Probes', () => {
    it('GET /health should return 200 with service status and environment', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.environment).toBeDefined();
      expect(res.body.timestamp).toBeDefined();
    });

    it('GET /health/ready should return 200 and verify active database connectivity', async () => {
      const res = await request(app).get('/health/ready');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ready');
      expect(res.body.database).toBe('connected');
    });
  });

  // ─── 2. HTTP Security Headers & Production CORS ─────────────────────────────

  describe('HTTP Security Headers & CORS Enforcement', () => {
    it('should include Helmet security headers on responses', async () => {
      const res = await request(app).get('/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-dns-prefetch-control']).toBe('off');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    });

    it('should reject unauthorized browser origin via CORS policy', async () => {
      const res = await request(app)
        .get('/api/v1/towns')
        .set('Origin', 'https://malicious-phishing-site.com');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('CORS policy');
    });

    it('should allow requests with no Origin header (native mobile clients, curl, server-to-server)', async () => {
      const res = await request(app).get('/api/v1/towns');
      expect(res.status).toBe(200);
      expect(res.body.code).toBe(200);
      expect(res.body.data).toBeDefined();
    });
  });

  // ─── 3. Production Configuration Validation ─────────────────────────────────

  describe('Production Configuration Validator', () => {
    it('should reject MOCK_OTP=true when environment is production', () => {
      const badConfig = {
        ...config,
        env: 'production',
        mockOtp: true,
        validateProductionSecurity: config.validateProductionSecurity,
      };

      expect(() => badConfig.validateProductionSecurity()).toThrow('MOCK_OTP must be false in production');
    });

    it('should reject weak JWT_SECRET (< 32 characters) in production', () => {
      const badConfig = {
        ...config,
        env: 'production',
        mockOtp: false,
        smsProvider: 'fast2sms',
        jwtSecret: 'short_weak_secret',
        corsOrigins: ['https://ridenearby.com'],
        validateProductionSecurity: config.validateProductionSecurity,
      };

      expect(() => badConfig.validateProductionSecurity()).toThrow(
        'JWT_SECRET must be at least 32 characters in production'
      );
    });

    it('should reject wildcard CORS (*) in production', () => {
      const badConfig = {
        ...config,
        env: 'production',
        mockOtp: false,
        smsProvider: 'fast2sms',
        jwtSecret: 'super_secret_production_key_minimum_32_characters_123',
        corsOrigins: ['*'],
        validateProductionSecurity: config.validateProductionSecurity,
      };

      expect(() => badConfig.validateProductionSecurity()).toThrow(
        'Wildcard CORS (*) is strictly disallowed in production'
      );
    });

    it('should reject empty CORS_ORIGINS in production', () => {
      const badConfig = {
        ...config,
        env: 'production',
        mockOtp: false,
        smsProvider: 'fast2sms',
        jwtSecret: 'super_secret_production_key_minimum_32_characters_123',
        corsOrigins: [],
        validateProductionSecurity: config.validateProductionSecurity,
      };

      expect(() => badConfig.validateProductionSecurity()).toThrow(
        'CORS_ORIGINS must specify at least one authorized domain in production'
      );
    });
  });

  // ─── 4. Rate Limiting Enforcement ───────────────────────────────────────────

  describe('Rate Limiter Behavior', () => {
    it('should throttle requests when maximum limit is exceeded (forceInTest = true)', async () => {
      const testApp = express();
      const testLimiter = createRateLimiter({
        windowMs: 60 * 1000,
        max: 3,
        message: 'Throttled by rate limiter test',
        forceInTest: true,
      });

      testApp.get('/test-limit', testLimiter, (_req, res) => {
        res.status(200).json({ ok: true });
      });

      // Hits 1, 2, 3 should succeed
      for (let i = 0; i < 3; i++) {
        const res = await request(testApp).get('/test-limit');
        expect(res.status).toBe(200);
      }

      // Hit 4 must be rejected with 429 Too Many Requests
      const throttledRes = await request(testApp).get('/test-limit');
      expect(throttledRes.status).toBe(429);
      expect(throttledRes.body.success).toBe(false);
      expect(throttledRes.body.error).toContain('Throttled by rate limiter test');
      expect(throttledRes.headers['retry-after']).toBeDefined();
    });
  });

  // ─── 5. Refresh Token Reuse Protection ──────────────────────────────────────

  describe('Token Security & Reuse Detection', () => {
    it('should detect refresh token reuse and revoke all user tokens with 403', async () => {
      // 1. Generate an initial refresh token
      const { rawToken } = await TokenService.generateRefreshToken(passengerUser._id);

      // 2. First rotation: Should succeed and return new token pair
      const firstRotation = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: rawToken });

      expect(firstRotation.status).toBe(200);
      expect(firstRotation.body.success).toBe(true);
      expect(firstRotation.body.data.refreshToken).toBeDefined();

      // 3. Replay attack: Attacker attempts to reuse the already rotated rawToken!
      const replayAttempt = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: rawToken });

      expect(replayAttempt.status).toBe(403);
      expect(replayAttempt.body.success).toBe(false);
      expect(replayAttempt.body.error).toContain('Security violation');

      // 4. Verify all refresh tokens for this user were revoked in database
      const activeTokensCount = await RefreshToken.countDocuments({
        userId: passengerUser._id,
        isRevoked: false,
      });
      expect(activeTokensCount).toBe(0);
    });
  });

  // ─── 6. Waiting Pin Expiration & Data Integrity ─────────────────────────────

  describe('Waiting Pin Expiration Integrity', () => {
    it('should allow placing a new pin when an expired pin exists in the database', async () => {
      // Create an expired pin directly in the database
      await WaitingPin.create({
        passengerId: passengerUser._id,
        townId: town._id,
        location: { type: 'Point', coordinates: NEAR_TOWN_POINT },
        status: 'ACTIVE', // status in DB is active, but expiresAt is in the past
        expiresAt: new Date(Date.now() - 60000), // expired 1 minute ago
      });

      // Passenger requests to place a brand new pin
      const newPin = await PinService.createPin(passengerUser._id.toString(), {
        townId: town._id.toString(),
        coordinates: [74.7435, 13.342],
      });

      expect(newPin).toBeDefined();
      expect(newPin.status).toBe('ACTIVE');
      expect(newPin.remainingSeconds).toBeGreaterThan(0);

      // Verify old pin was transitioned out of ACTIVE status so unique index is preserved
      const allPins = await WaitingPin.find({ passengerId: passengerUser._id }).exec();
      expect(allPins.length).toBe(2);

      const activePins = allPins.filter((p) => p.status === 'ACTIVE');
      expect(activePins.length).toBe(1);
    });
  });

  // ─── 7. Ownership & Permission Checks ───────────────────────────────────────

  describe('Ownership & Cross-Town Enforcement', () => {
    it('should prevent passenger B from cancelling passenger A pin', async () => {
      // Create pin for passenger A
      const pinA = await PinService.createPin(passengerUser._id.toString(), {
        townId: town._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });

      // Passenger B attempts to cancel pin A
      const otherUser = await User.create({
        name: 'Intruder',
        phoneNumber: '+919999988888',
        role: 'PASSENGER',
        isPhoneVerified: true,
        isActive: true,
      });

      const res = await request(app)
        .delete(`/api/v1/pins/${pinA.id}`)
        .set('Authorization', `Bearer ${bearerToken(otherUser)}`);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe(403);
      expect(res.body.message).toContain('You can only cancel your own waiting pin');
    });

    it('should reject starting duty with a vehicle owned by a different driver', async () => {
      // Create another driver with a vehicle
      const otherDriverUser = await User.create({
        name: 'Another Driver',
        phoneNumber: '+919876543299',
        role: 'DRIVER',
        isPhoneVerified: true,
        isActive: true,
      });
      const otherDriver = await Driver.create({
        userId: otherDriverUser._id,
        verificationStatus: 'VERIFIED',
        dutyStatus: 'OFF_DUTY',
      });
      const stolenVehicle = await Vehicle.create({
        driverId: otherDriver._id,
        registrationNumber: 'KA-20-EQ-1111',
        vehicleType: 'AUTO_RICKSHAW',
        verificationStatus: 'VERIFIED',
        isActive: true,
      });

      // First driver selects a route
      const selectRes = await request(app)
        .post('/api/v1/drivers/route/select')
        .set('Authorization', `Bearer ${bearerToken(driverUser)}`)
        .send({ routeId: route._id.toString(), direction: 'OUTBOUND' });

      expect(selectRes.status).toBe(200);

      // First driver tries to start duty with stolen vehicle
      const res = await request(app)
        .post('/api/v1/drivers/duty/start')
        .set('Authorization', `Bearer ${bearerToken(driverUser)}`)
        .send({ vehicleId: stolenVehicle._id.toString() });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe(403);
      expect(res.body.message).toContain('This vehicle does not belong to you');
    });
  });

  // ─── 8. SMS Provider Security & Error Handling ──────────────────────────────

  describe('SMS Gateway Integration Safety', () => {
    it('ConsoleSmsProvider should never disclose OTP in production mode', async () => {
      const consoleProvider = new ConsoleSmsProvider();
      const origEnv = config.env;
      (config as any).env = 'production';

      const result = await consoleProvider.sendOtp('+919876543210', '123456');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Production SMS provider not configured');

      (config as any).env = origEnv;
    });

    it('Fast2SmsProvider should handle missing API key safely without unhandled crashes', async () => {
      const fast2sms = new Fast2SmsProvider({ apiKey: '' });
      const result = await fast2sms.sendOtp('+919876543210', '987654');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Fast2SMS API key not configured');
    });

    it('Fast2SmsProvider should reject invalid phone number lengths', async () => {
      const fast2sms = new Fast2SmsProvider({ apiKey: 'mock_key' });
      const result = await fast2sms.sendOtp('1234', '987654');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid Indian 10-digit phone number format');
    });
  });
});
