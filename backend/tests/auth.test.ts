import request from 'supertest';
import app from '../src/app';
import { User } from '../src/models/User';
import { OtpRecord } from '../src/models/OtpRecord';
import { RefreshToken } from '../src/models/RefreshToken';
import { MockSmsProvider } from '../src/services/sms/MockSmsProvider';
import { TokenService } from '../src/services/tokenService';
import { OtpService } from '../src/services/otpService';
import { config } from '../src/config';
import jwt from 'jsonwebtoken';

describe('Milestone 3 - Authentication & Authorization Integration Tests', () => {
  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      OtpRecord.deleteMany({}),
      RefreshToken.deleteMany({}),
    ]);
    MockSmsProvider.clear();
  });

  afterEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      OtpRecord.deleteMany({}),
      RefreshToken.deleteMany({}),
    ]);
    MockSmsProvider.clear();
  });

  describe('1. OTP Request & Delivery Flow', () => {
    it('should successfully request an OTP and store it hashed', async () => {
      const res = await request(app)
        .post('/api/v1/auth/otp/request')
        .send({ phoneNumber: '9845012345' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Check delivered mock OTP
      const deliveredOtp = MockSmsProvider.getLastOtp('+919845012345');
      expect(deliveredOtp).toBeDefined();
      expect(deliveredOtp).toMatch(/^\d{6}$/);

      // Verify OTP is hashed in the database (never stored raw)
      const record = await OtpRecord.findOne({ phoneNumber: '+919845012345' });
      expect(record).not.toBeNull();
      expect(record?.hashedOtp).not.toBe(deliveredOtp);
      expect(record?.hashedOtp).toBe(OtpService.hashOtp('+919845012345', deliveredOtp!));
    });

    it('should reject invalid phone numbers', async () => {
      const res = await request(app)
        .post('/api/v1/auth/otp/request')
        .send({ phoneNumber: '123' }); // Too short

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should invalidate previous OTP when a new OTP is requested', async () => {
      // First request
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845012345' });
      const firstOtp = MockSmsProvider.getLastOtp('+919845012345');

      // Second request
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845012345' });
      const secondOtp = MockSmsProvider.getLastOtp('+919845012345');

      expect(secondOtp).toBeDefined();

      // First OTP should fail because it was invalidated by the new request
      const verifyOld = await request(app)
        .post('/api/v1/auth/otp/verify')
        .send({ phoneNumber: '9845012345', otp: firstOtp });

      expect(verifyOld.status).toBe(400);
    });
  });

  describe('2. OTP Verification & User Registration', () => {
    it('should register a new user with default role PASSENGER and isPhoneVerified true', async () => {
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845022222' });
      const otp = MockSmsProvider.getLastOtp('+919845022222');

      const res = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845022222',
        otp,
        name: 'Arun Bhat',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe('PASSENGER');
      expect(res.body.data.user.name).toBe('Arun Bhat');
      expect(res.body.data.user.isPhoneVerified).toBe(true);
      expect(res.body.data.tokens.accessToken).toBeDefined();
      expect(res.body.data.tokens.refreshToken).toBeDefined();

      // Check DB
      const dbUser = await User.findOne({ phoneNumber: '+919845022222' });
      expect(dbUser).not.toBeNull();
      expect(dbUser?.role).toBe('PASSENGER');
      expect(dbUser?.isPhoneVerified).toBe(true);
    });

    it('should prevent duplicate account creation when an existing user logs in', async () => {
      // Pre-existing user
      const existing = await User.create({
        name: 'Existing Passenger',
        phoneNumber: '+919845033333',
        role: 'PASSENGER',
        isPhoneVerified: true,
      });

      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845033333' });
      const otp = MockSmsProvider.getLastOtp('+919845033333');

      const res = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845033333',
        otp,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.user.id).toBe(existing._id.toString());

      // Count users with this phone number (must be exactly 1)
      const count = await User.countDocuments({ phoneNumber: '+919845033333' });
      expect(count).toBe(1);
    });

    it('should prevent public registration from assigning ADMIN or DRIVER roles', async () => {
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845044444' });
      const otp = MockSmsProvider.getLastOtp('+919845044444');

      // Attempt to sneak in role: 'ADMIN' in request payload
      const res = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845044444',
        otp,
        role: 'ADMIN',
      });

      expect(res.status).toBe(200);
      // Role MUST remain PASSENGER
      expect(res.body.data.user.role).toBe('PASSENGER');

      const user = await User.findOne({ phoneNumber: '+919845044444' });
      expect(user?.role).toBe('PASSENGER');
    });

    it('should reject incorrect OTP', async () => {
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845055555' });

      const res = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845055555',
        otp: '000000', // Incorrect
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Invalid OTP/);
    });

    it('should enforce OTP attempt limit (max 3 attempts)', async () => {
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845066666' });
      const correctOtp = MockSmsProvider.getLastOtp('+919845066666');

      // Attempt 1 (Wrong)
      await request(app).post('/api/v1/auth/otp/verify').send({ phoneNumber: '9845066666', otp: '111111' });
      // Attempt 2 (Wrong)
      await request(app).post('/api/v1/auth/otp/verify').send({ phoneNumber: '9845066666', otp: '222222' });
      // Attempt 3 (Wrong)
      await request(app).post('/api/v1/auth/otp/verify').send({ phoneNumber: '9845066666', otp: '333333' });

      // Attempt 4 with correct OTP should now be rejected because max attempts exceeded
      const res = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845066666',
        otp: correctOtp,
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/attempts exceeded|expired/i);
    });

    it('should prevent OTP reuse', async () => {
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845077777' });
      const otp = MockSmsProvider.getLastOtp('+919845077777');

      // First verification (Success)
      const res1 = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845077777',
        otp,
      });
      expect(res1.status).toBe(200);

      // Replay identical OTP verification (Must Fail)
      const res2 = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845077777',
        otp,
      });
      expect(res2.status).toBe(400);
    });

    it('should reject expired OTP', async () => {
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845088888' });
      const otp = MockSmsProvider.getLastOtp('+919845088888');

      // Manually set expiresAt into the past
      await OtpRecord.updateOne(
        { phoneNumber: '+919845088888' },
        { $set: { expiresAt: new Date(Date.now() - 60 * 1000) } }
      );

      const res = await request(app).post('/api/v1/auth/otp/verify').send({
        phoneNumber: '9845088888',
        otp,
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/expired/i);
    });
  });

  describe('3. JWT Authentication & Middleware Protection', () => {
    let validToken: string;
    let userId: string;

    beforeEach(async () => {
      const user = await User.create({
        name: 'Protected User',
        phoneNumber: '+919845099999',
        role: 'PASSENGER',
        isPhoneVerified: true,
      });
      userId = user._id.toString();
      validToken = TokenService.generateAccessToken(user);
    });

    it('should allow access to /api/v1/me with a valid JWT', async () => {
      const res = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.id).toBe(userId);
      expect(res.body.data.user.name).toBe('Protected User');
    });

    it('should reject requests with missing Authorization header', async () => {
      const res = await request(app).get('/api/v1/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should reject requests with invalid JWT signature', async () => {
      const forgedToken = jwt.sign({ sub: userId }, 'wrong_secret', { expiresIn: '1h' });
      const res = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${forgedToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/Invalid access token/i);
    });

    it('should reject expired JWT', async () => {
      const expiredToken = jwt.sign(
        { sub: userId, role: 'PASSENGER', isPhoneVerified: true },
        config.jwtSecret,
        { expiresIn: '-1s' }
      );

      const res = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/expired/i);
    });

    it('should reject access if user account has been deactivated (isActive = false)', async () => {
      await User.findByIdAndUpdate(userId, { isActive: false });

      const res = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/suspended or deactivated/i);
    });
  });

  describe('4. Refresh Token Lifecycle, Rotation & Reuse Detection', () => {
    let user: any;
    let initialRefreshToken: string;

    beforeEach(async () => {
      user = await User.create({
        name: 'Token User',
        phoneNumber: '+919845011122',
        role: 'PASSENGER',
        isPhoneVerified: true,
      });

      const tokenData = await TokenService.generateRefreshToken(user._id);
      initialRefreshToken = tokenData.rawToken;
    });

    it('should rotate refresh token and issue a new access token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: initialRefreshToken });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.refreshToken).not.toBe(initialRefreshToken); // Rotated
    });

    it('should DETECT REUSE of an already-rotated refresh token and revoke all sessions', async () => {
      // Rotate once
      const res1 = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: initialRefreshToken });
      expect(res1.status).toBe(200);

      // Malicious or accidental replay of the initial refresh token
      const res2 = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: initialRefreshToken });

      // Must be blocked with 403 Security violation
      expect(res2.status).toBe(403);
      expect(res2.body.error).toMatch(/reuse detected/i);

      // Verify that all tokens in the session family were revoked
      const activeTokens = await RefreshToken.countDocuments({
        userId: user._id,
        isRevoked: false,
      });
      expect(activeTokens).toBe(0);
    });

    it('should revoke token on logout', async () => {
      const res = await request(app)
        .post('/api/v1/auth/logout')
        .send({ refreshToken: initialRefreshToken });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Using the logged out token must fail
      const tryRefresh = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: initialRefreshToken });

      expect(tryRefresh.status).toBe(403); // Revoked reuse detection
    });

    it('should revoke all user sessions on logout-all', async () => {
      const accessToken = TokenService.generateAccessToken(user);

      // Issue 3 separate sessions
      await TokenService.generateRefreshToken(user._id);
      await TokenService.generateRefreshToken(user._id);
      await TokenService.generateRefreshToken(user._id);

      const res = await request(app)
        .post('/api/v1/auth/logout-all')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const remainingActive = await RefreshToken.countDocuments({
        userId: user._id,
        isRevoked: false,
      });
      expect(remainingActive).toBe(0);
    });
  });

  describe('5. Profile Management Endpoints', () => {
    let testUser: any;
    let token: string;

    beforeEach(async () => {
      testUser = await User.create({
        name: 'Ravi Verma',
        phoneNumber: '+919876543299',
        role: 'PASSENGER',
        isPhoneVerified: true,
        isActive: true,
      });
      token = TokenService.generateAccessToken(testUser);
    });

    it('GET /api/v1/me should return authenticated user profile', async () => {
      const res = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.name).toBe('Ravi Verma');
      expect(res.body.data.user.phoneNumber).toBe('+919876543299');
      expect(res.body.data.user.role).toBe('PASSENGER');
    });

    it('PATCH /api/v1/me should successfully update name', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Ravi K. Verma' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.name).toBe('Ravi K. Verma');

      const updated = await User.findById(testUser._id);
      expect(updated?.name).toBe('Ravi K. Verma');
    });

    it('PATCH /api/v1/me should reject short name with 400', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'R' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Name must be at least 2 characters');
    });

    it('PATCH /api/v1/me should reject unauthenticated request with 401', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .send({ name: 'Hacker' });

      expect(res.status).toBe(401);
    });
  });
});

