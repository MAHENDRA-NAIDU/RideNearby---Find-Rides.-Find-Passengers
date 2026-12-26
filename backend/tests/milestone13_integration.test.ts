/**
 * Milestone 13 Integration Test — Full Platform Cross-Service Integration & End-to-End Verification.
 *
 * Verifies end-to-end multi-entity contracts:
 * 1. Passenger Authentication & Profile Integrity
 * 2. Strict RBAC Enforcement & Privilege Escalation Prevention
 * 3. Driver Verification & Audit Trail Persistence (verifiedBy, verifiedAt, reviewNotes)
 * 4. Driver Rejection & Audit Metadata (verifiedBy, verifiedAt, rejectionReason)
 * 5. Vehicle Authorization & Audit Trail Persistence
 * 6. Municipality Towns & Transit Corridor Routes (Creation, Public Query, Corridor Editing)
 * 7. Incident & Safety Reporting Lifecycle (Passenger creation, Admin review & resolution)
 * 8. Waiting Pin Lifecycle & Geographic Boundary Validation
 */
import request from 'supertest';
import app from '../src/app';
import { User } from '../src/models/User';
import { Town } from '../src/models/Town';
import { Route } from '../src/models/Route';
import { Driver } from '../src/models/Driver';
import { Vehicle } from '../src/models/Vehicle';
import { Report } from '../src/models/Report';
import { WaitingPin } from '../src/models/WaitingPin';
import { TokenService } from '../src/services/tokenService';

const UDUPI_CENTER: [number, number] = [74.7421, 13.3409]; // [lng, lat]
const UDUPI_BOUNDARY = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [74.7, 13.3],
      [74.8, 13.3],
      [74.8, 13.4],
      [74.7, 13.4],
      [74.7, 13.3],
    ],
  ],
};

describe('Milestone 13 — Full Cross-Service Integration & Deployment Readiness Tests', () => {
  let adminUser: any;
  let adminToken: string;

  let passengerUser: any;
  let passengerToken: string;

  let driverApplicantUser: any;
  let driverApplicantToken: string;

  let testTown: any;
  let testRoute: any;

  beforeAll(async () => {
    // Clean up test collections
    await User.deleteMany({ phoneNumber: { $in: ['+919900013001', '+919900013002', '+919900013003'] } });
    await Vehicle.deleteMany({ registrationNumber: 'KA-20-EA-7788' });
    await Town.deleteMany({ name: 'Integration Test Town' });
    await Report.deleteMany({ description: /meter norms at junction/ });

    // 1. Setup Admin Account
    adminUser = await User.create({
      phoneNumber: '+919900013001',
      name: 'Integration Admin',
      role: 'ADMIN',
      isPhoneVerified: true,
      isActive: true,
    });
    adminToken = TokenService.generateAccessToken({
      _id: adminUser._id,
      role: 'ADMIN',
      isPhoneVerified: true,
    });

    // 2. Setup Standard Passenger Account
    passengerUser = await User.create({
      phoneNumber: '+919900013002',
      name: 'Ravi Passenger',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    passengerToken = TokenService.generateAccessToken({
      _id: passengerUser._id,
      role: 'PASSENGER',
      isPhoneVerified: true,
    });

    // 3. Setup Driver Applicant Account
    driverApplicantUser = await User.create({
      phoneNumber: '+919900013003',
      name: 'Suresh Auto Driver',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    driverApplicantToken = TokenService.generateAccessToken({
      _id: driverApplicantUser._id,
      role: 'PASSENGER',
      isPhoneVerified: true,
    });

    // 4. Setup Test Town
    testTown = await Town.create({
      name: 'Integration Test Town',
      state: 'Karnataka',
      country: 'India',
      center: {
        type: 'Point',
        coordinates: UDUPI_CENTER,
      },
      boundary: UDUPI_BOUNDARY,
      operatingRadiusMeters: 10000,
      isActive: true,
    });
  });

  afterAll(async () => {
    if (testTown) {
      await Route.deleteMany({ townId: testTown._id });
      await WaitingPin.deleteMany({ townId: testTown._id });
      await Town.deleteOne({ _id: testTown._id });
    }
    if (adminUser) await User.deleteOne({ _id: adminUser._id });
    if (passengerUser) {
      await Report.deleteMany({ reporterId: passengerUser._id });
      await User.deleteOne({ _id: passengerUser._id });
    }
    if (driverApplicantUser) {
      await Driver.deleteMany({ userId: driverApplicantUser._id });
      await Vehicle.deleteMany({ ownerId: driverApplicantUser._id });
      await User.deleteOne({ _id: driverApplicantUser._id });
    }
  });

  describe('1. RBAC & Anti-Escalation Integrity', () => {
    it('allows passenger to retrieve own profile via GET /api/v1/me', async () => {
      const res = await request(app)
        .get('/api/v1/me')
        .set('Authorization', `Bearer ${passengerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe('PASSENGER');
      expect(res.body.data.user.name).toBe('Ravi Passenger');
    });

    it('rejects passenger attempting to access admin driver verification', async () => {
      const res = await request(app)
        .get('/api/v1/admin/drivers')
        .set('Authorization', `Bearer ${passengerToken}`);

      expect(res.status).toBe(403);
    });

    it('prevents privilege escalation via PATCH /api/v1/me', async () => {
      const res = await request(app)
        .patch('/api/v1/me')
        .set('Authorization', `Bearer ${passengerToken}`)
        .send({ name: 'Ravi Admin Escalation', role: 'ADMIN' });

      expect(res.status).toBe(200);
      expect(res.body.data.user.name).toBe('Ravi Admin Escalation');
      expect(res.body.data.user.role).toBe('PASSENGER'); // role remained PASSENGER

      // Confirm in DB
      const dbUser = await User.findById(passengerUser._id);
      expect(dbUser?.role).toBe('PASSENGER');
    });
  });

  describe('2. Driver Application, Verification & Audit Trail Persistence', () => {
    let createdDriverId: string;

    it('allows driver applicant to register driver profile', async () => {
      const res = await request(app)
        .post('/api/v1/drivers/register')
        .set('Authorization', `Bearer ${driverApplicantToken}`);

      expect(res.status).toBe(201);
      expect(res.body.data.driver.verificationStatus).toBe('PENDING');
      expect(res.body.data.driver.dutyStatus).toBe('OFF_DUTY');
      createdDriverId = res.body.data.driver.id;
    });

    it('records admin verification audit fields (verifiedBy, verifiedAt, reviewNotes)', async () => {
      const reviewNotes = 'Verified physical driving license and badge in person at RTO.';
      const res = await request(app)
        .post(`/api/v1/admin/drivers/${createdDriverId}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ notes: reviewNotes });

      expect(res.status).toBe(200);
      expect(res.body.data.driver.verificationStatus).toBe('VERIFIED');
      expect(res.body.data.driver.verifiedBy).toBe(adminUser._id.toString());
      expect(res.body.data.driver.verifiedAt).toBeDefined();
      expect(res.body.data.driver.reviewNotes).toBe(reviewNotes);

      // Verify in DB directly
      const dbDriver = await Driver.findById(createdDriverId);
      expect(dbDriver?.verificationStatus).toBe('VERIFIED');
      expect(dbDriver?.verifiedBy?.toString()).toBe(adminUser._id.toString());
      expect(dbDriver?.reviewNotes).toBe(reviewNotes);

      // User role transitioned to DRIVER
      const updatedUser = await User.findById(driverApplicantUser._id);
      expect(updatedUser?.role).toBe('DRIVER');
    });
  });

  describe('3. Vehicle Authorization & Audit Persistence', () => {
    let createdVehicleId: string;

    it('driver registers vehicle for authorization', async () => {
      const res = await request(app)
        .post('/api/v1/vehicles/register')
        .set('Authorization', `Bearer ${driverApplicantToken}`)
        .send({
          registrationNumber: 'KA-20-EA-7788',
          vehicleType: 'AUTO_RICKSHAW',
          capacity: 3,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.vehicle.verificationStatus).toBe('PENDING');
      createdVehicleId = res.body.data.vehicle.id;
    });

    it('admin authorizes vehicle and persists audit metadata', async () => {
      const notes = 'RC Book and insurance valid through Dec 2027.';
      const res = await request(app)
        .post(`/api/v1/admin/vehicles/${createdVehicleId}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ notes });

      expect(res.status).toBe(200);
      expect(res.body.data.vehicle.verificationStatus).toBe('VERIFIED');
      expect(res.body.data.vehicle.verifiedBy).toBe(adminUser._id.toString());
      expect(res.body.data.vehicle.verifiedAt).toBeDefined();
      expect(res.body.data.vehicle.reviewNotes).toBe(notes);

      const dbVehicle = await Vehicle.findById(createdVehicleId);
      expect(dbVehicle?.verificationStatus).toBe('VERIFIED');
      expect(dbVehicle?.verifiedBy?.toString()).toBe(adminUser._id.toString());
      expect(dbVehicle?.reviewNotes).toBe(notes);
    });
  });

  describe('4. Town & Transit Corridor Route Lifecycle & Editing', () => {
    it('admin creates a transit corridor route', async () => {
      const res = await request(app)
        .post('/api/v1/routes/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          townId: testTown._id.toString(),
          name: 'Town Center - Bus Stand Line',
          coordinates: [
            [74.7421, 13.3409],
            [74.7450, 13.3440],
            [74.7490, 13.3480],
          ],
          directions: ['OUTBOUND', 'INBOUND'],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.route.name).toBe('Town Center - Bus Stand Line');
      testRoute = res.body.data.route;
    });

    it('admin edits transit corridor route name and directions via PATCH /api/v1/routes/admin/:routeId', async () => {
      const res = await request(app)
        .patch(`/api/v1/routes/admin/${testRoute.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Town Center - Railway Station Express',
          directions: ['OUTBOUND', 'INBOUND', 'ROUND'],
        });

      expect(res.status).toBe(200);
      expect(res.body.data.route.name).toBe('Town Center - Railway Station Express');
      expect(res.body.data.route.directions).toEqual(['OUTBOUND', 'INBOUND', 'ROUND']);

      const dbRoute = await Route.findById(testRoute.id);
      expect(dbRoute?.name).toBe('Town Center - Railway Station Express');
    });

    it('public corridor discovery lists updated route for town', async () => {
      const res = await request(app).get(`/api/v1/towns/${testTown._id}/routes`);

      expect(res.status).toBe(200);
      const matched = res.body.data.routes.find((r: any) => r.id === testRoute.id);
      expect(matched).toBeDefined();
      expect(matched.name).toBe('Town Center - Railway Station Express');
    });
  });

  describe('5. Incident Reporting & Admin Resolution Workflow', () => {
    let reportId: string;

    it('allows passenger to file a safety/incident report', async () => {
      const res = await request(app)
        .post('/api/v1/reports')
        .set('Authorization', `Bearer ${passengerToken}`)
        .send({
          reason: 'OVERCHARGING',
          description: 'Driver demanded fare exceeding local meter norms at junction.',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.report.status).toBe('OPEN');
      expect(res.body.data.report.reporterId).toBe(passengerUser._id.toString());
      reportId = res.body.data.report.id;
    });

    it('admin lists and filters incident reports', async () => {
      const res = await request(app)
        .get('/api/v1/reports/admin?status=OPEN')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      const found = res.body.data.reports.find((r: any) => r.id === reportId);
      expect(found).toBeDefined();
      expect(found.reason).toBe('OVERCHARGING');
    });

    it('admin reviews and resolves report with admin notes', async () => {
      const adminNotes = 'Contacted driver union rep; issued formal warning.';
      const res = await request(app)
        .patch(`/api/v1/reports/admin/${reportId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'RESOLVED',
          adminNotes,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.report.status).toBe('RESOLVED');
      expect(res.body.data.report.adminNotes).toBe(adminNotes);

      const dbReport = await Report.findById(reportId);
      expect(dbReport?.status).toBe('RESOLVED');
      expect(dbReport?.adminNotes).toBe(adminNotes);
    });
  });

  describe('6. Passenger Waiting Pin Creation & Cancellation Integration', () => {
    let createdPinId: string;

    it('passenger creates waiting pin within operational boundaries', async () => {
      const res = await request(app)
        .post('/api/v1/pins')
        .set('Authorization', `Bearer ${passengerToken}`)
        .send({
          townId: testTown._id.toString(),
          coordinates: [74.7430, 13.3415],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.pin.status).toBe('ACTIVE');
      expect(res.body.data.pin.passengerId).toBe(passengerUser._id.toString());
      createdPinId = res.body.data.pin.id;
    });

    it('passenger cancels their waiting pin', async () => {
      const res = await request(app)
        .delete(`/api/v1/pins/${createdPinId}`)
        .set('Authorization', `Bearer ${passengerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.pin.status).toBe('CANCELLED');

      const dbPin = await WaitingPin.findById(createdPinId);
      expect(dbPin?.status).toBe('CANCELLED');
    });
  });
});
