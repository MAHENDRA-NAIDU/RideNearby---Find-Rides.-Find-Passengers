import request from 'supertest';
import app from '../src/app';
import { User } from '../src/models/User';
import { OtpRecord } from '../src/models/OtpRecord';
import { RefreshToken } from '../src/models/RefreshToken';
import { MockSmsProvider } from '../src/services/sms/MockSmsProvider';

describe('Milestone 9 - Passenger Authentication & Account Management Integration Tests', () => {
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

  describe('1. Full Passenger Registration Flow', () => {
    it('should complete registration from phone OTP request to profile creation', async () => {
      // Step 1: Request OTP with name & phone
      const reqRes = await request(app)
        .post('/api/v1/auth/otp/request')
        .send({
          phoneNumber: '9845112233',
          name: 'Priya Sharma',
        });

      expect(reqRes.status).toBe(200);
      expect(reqRes.body.success).toBe(true);

      const otp = MockSmsProvider.getLastOtp('+919845112233');
      expect(otp).toBeDefined();

      // Step 2: Verify OTP
      const verifyRes = await request(app)
        .post('/api/v1/auth/otp/verify')
        .send({
          phoneNumber: '+919845112233',
          otp,
          name: 'Priya Sharma',
        });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.data.tokens).toBeDefined();
      expect(verifyRes.body.data.tokens.accessToken).toBeDefined();
      expect(verifyRes.body.data.tokens.refreshToken).toBeDefined();
      expect(verifyRes.body.data.user.name).toBe('Priya Sharma');
      expect(verifyRes.body.data.user.phoneNumber).toBe('+919845112233');
      expect(verifyRes.body.data.user.role).toBe('PASSENGER');

      // Verify in DB
      const user = await User.findOne({ phoneNumber: '+919845112233' });
      expect(user).not.toBeNull();
      expect(user?.name).toBe('Priya Sharma');
      expect(user?.isPhoneVerified).toBe(true);
    });

    it('should reject invalid or non-Indian phone numbers', async () => {
      const res = await request(app)
        .post('/api/v1/auth/otp/request')
        .send({
          phoneNumber: '12345',
          name: 'Invalid User',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('2. Passenger Login Flow', () => {
    it('should allow an existing passenger to log in and fetch profile', async () => {
      // Pre-create passenger
      await User.create({
        name: 'Arjun Rao',
        phoneNumber: '+919845223344',
        role: 'PASSENGER',
        isPhoneVerified: true,
        isActive: true,
      });

      // Request OTP
      const reqRes = await request(app)
        .post('/api/v1/auth/otp/request')
        .send({ phoneNumber: '9845223344' });

      expect(reqRes.status).toBe(200);
      const otp = MockSmsProvider.getLastOtp('+919845223344');

      // Verify OTP
      const verifyRes = await request(app)
        .post('/api/v1/auth/otp/verify')
        .send({
          phoneNumber: '+919845223344',
          otp,
        });

      expect(verifyRes.status).toBe(200);
      const accessToken = verifyRes.body.data.tokens.accessToken;

      // GET /api/v1/me
      const profileRes = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(profileRes.status).toBe(200);
      expect(profileRes.body.data.user.name).toBe('Arjun Rao');
      expect(profileRes.body.data.user.phoneNumber).toBe('+919845223344');
    });

    it('should reject invalid OTP code during login verification', async () => {
      await request(app)
        .post('/api/v1/auth/otp/request')
        .send({ phoneNumber: '9845223344' });

      const verifyRes = await request(app)
        .post('/api/v1/auth/otp/verify')
        .send({
          phoneNumber: '+919845223344',
          otp: '000000', // Invalid code
        });

      expect(verifyRes.status).toBe(400);
      expect(verifyRes.body.success).toBe(false);
      expect(verifyRes.body.error).toContain('Invalid OTP code');
    });
  });

  describe('3. Passenger Profile Editing (PATCH /api/v1/me)', () => {
    let accessToken: string;
    let userId: string;

    beforeEach(async () => {
      const user = await User.create({
        name: 'Kavita Hegde',
        phoneNumber: '+919845334455',
        role: 'PASSENGER',
        isPhoneVerified: true,
        isActive: true,
      });
      userId = (user._id as any).toString();

      // Login to get tokens
      await request(app)
        .post('/api/v1/auth/otp/request')
        .send({ phoneNumber: '9845334455' });
      const otp = MockSmsProvider.getLastOtp('+919845334455');
      const verifyRes = await request(app)
        .post('/api/v1/auth/otp/verify')
        .send({ phoneNumber: '+919845334455', otp });
      accessToken = verifyRes.body.data.tokens.accessToken;
    });

    it('should successfully update name and persist to database', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Dr. Kavita Hegde' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.name).toBe('Dr. Kavita Hegde');

      // Verify subsequent GET returns updated name
      const getRes = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(getRes.body.data.user.name).toBe('Dr. Kavita Hegde');

      const dbUser = await User.findById(userId);
      expect(dbUser?.name).toBe('Dr. Kavita Hegde');
    });

    it('should reject name shorter than 2 characters with 400', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'K' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should reject unauthenticated profile updates with 401', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .send({ name: 'Impostor' });

      expect(res.status).toBe(401);
    });
  });

  describe('4. Session Termination & Multi-Device Logout', () => {
    let accessToken1: string;
    let refreshToken1: string;
    let accessToken2: string;
    let refreshToken2: string;

    beforeEach(async () => {
      await User.create({
        name: 'Suresh Bhat',
        phoneNumber: '+919845445566',
        role: 'PASSENGER',
        isPhoneVerified: true,
        isActive: true,
      });

      // Session 1 (e.g. Phone)
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845445566' });
      const otp1 = MockSmsProvider.getLastOtp('+919845445566');
      const v1 = await request(app).post('/api/v1/auth/otp/verify').send({ phoneNumber: '+919845445566', otp: otp1 });
      accessToken1 = v1.body.data.tokens.accessToken;
      refreshToken1 = v1.body.data.tokens.refreshToken;

      // Session 2 (e.g. Laptop)
      await request(app).post('/api/v1/auth/otp/request').send({ phoneNumber: '9845445566' });
      const otp2 = MockSmsProvider.getLastOtp('+919845445566');
      const v2 = await request(app).post('/api/v1/auth/otp/verify').send({ phoneNumber: '+919845445566', otp: otp2 });
      accessToken2 = v2.body.data.tokens.accessToken;
      refreshToken2 = v2.body.data.tokens.refreshToken;
    });

    it('single logout should revoke only the calling session refreshToken', async () => {
      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${accessToken1}`)
        .send({ refreshToken: refreshToken1 });

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      // Refreshing with session 1 token should fail with 403 (revoked/reuse violation)
      const refresh1 = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: refreshToken1 });
      expect([401, 403]).toContain(refresh1.status);

      // Session 2 refresh token should still be valid
      const refresh2 = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: refreshToken2 });
      expect(refresh2.status).toBe(200);
    });

    it('logout-all should revoke all active sessions across all devices', async () => {
      const logoutAllRes = await request(app)
        .post('/api/v1/auth/logout-all')
        .set('Authorization', `Bearer ${accessToken1}`);

      expect(logoutAllRes.status).toBe(200);
      expect(logoutAllRes.body.success).toBe(true);

      // Both refresh tokens should now be rejected
      const refresh1 = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: refreshToken1 });
      expect([401, 403]).toContain(refresh1.status);

      const refresh2 = await request(app)
        .post('/api/v1/auth/token/refresh')
        .send({ refreshToken: refreshToken2 });
      expect([401, 403]).toContain(refresh2.status);
    });
  });
});
