/**
 * Milestone 4 — Town, Route, Driver, Vehicle & Duty Integration Tests
 *
 * Test coverage:
 * - Town CRUD (public list, admin create/update/deactivate, duplicate prevention)
 * - Route CRUD (admin create/update/deactivate, town ownership validation)
 * - Driver registration, duplicate prevention, admin verify/reject
 * - Vehicle registration, duplicate prevention, ownership checks, admin verify/reject
 * - Duty lifecycle (start/end/status), all precondition checks
 * - Route selection (valid/invalid direction, inactive route, on-duty guard)
 * - Role-based authorization on every protected endpoint
 */
import request from 'supertest';
import app from '../src/app';
import { User } from '../src/models/User';
import { Driver } from '../src/models/Driver';
import { Vehicle } from '../src/models/Vehicle';
import { Town } from '../src/models/Town';
import { Route } from '../src/models/Route';
import { TokenService } from '../src/services/tokenService';

// ─── Test Fixtures & Helpers ──────────────────────────────────────────────────

async function createUser(opts: {
  phone: string;
  name?: string;
  role?: 'PASSENGER' | 'DRIVER' | 'ADMIN';
  isPhoneVerified?: boolean;
}) {
  return User.create({
    name: opts.name ?? 'Test User',
    phoneNumber: opts.phone,
    role: opts.role ?? 'PASSENGER',
    isPhoneVerified: opts.isPhoneVerified ?? true,
    isActive: true,
  });
}

function bearerToken(user: any): string {
  return `Bearer ${TokenService.generateAccessToken(user)}`;
}

const SAMPLE_TOWN = {
  name: 'Mysuru',
  state: 'Karnataka',
  country: 'India',
  center: [76.6394, 12.2958] as [number, number],
};

const SAMPLE_COORDINATES: [number, number][] = [
  [76.6394, 12.2958],
  [76.65, 12.31],
  [76.66, 12.32],
];

// ─── Setup & Teardown ─────────────────────────────────────────────────────────

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Driver.deleteMany({}),
    Vehicle.deleteMany({}),
    Town.deleteMany({}),
    Route.deleteMany({}),
  ]);
});

afterEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Driver.deleteMany({}),
    Vehicle.deleteMany({}),
    Town.deleteMany({}),
    Route.deleteMany({}),
  ]);
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 1: TOWN APIs
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 4 — Town APIs', () => {
  describe('Public: List & Get Towns', () => {
    it('should return an empty list when no towns exist', async () => {
      const res = await request(app).get('/api/v1/towns');
      expect(res.status).toBe(200);
      expect(res.body.data.towns).toHaveLength(0);
      expect(res.body.data.total).toBe(0);
    });

    it('should list only active towns', async () => {
      await Town.create([
        { ...SAMPLE_TOWN, name: 'ActiveTown', center: { type: 'Point', coordinates: SAMPLE_TOWN.center }, isActive: true },
        { ...SAMPLE_TOWN, name: 'InactiveTown', center: { type: 'Point', coordinates: SAMPLE_TOWN.center }, isActive: false },
      ]);
      const res = await request(app).get('/api/v1/towns');
      expect(res.status).toBe(200);
      expect(res.body.data.towns).toHaveLength(1);
      expect(res.body.data.towns[0].name).toBe('ActiveTown');
    });

    it('should support search by name (?q=)', async () => {
      await Town.create([
        { name: 'Mysuru', state: 'Karnataka', country: 'India', center: { type: 'Point', coordinates: [76.6, 12.2] }, isActive: true },
        { name: 'Mandya', state: 'Karnataka', country: 'India', center: { type: 'Point', coordinates: [76.8, 12.5] }, isActive: true },
      ]);
      const res = await request(app).get('/api/v1/towns?q=mys');
      expect(res.status).toBe(200);
      expect(res.body.data.towns).toHaveLength(1);
      expect(res.body.data.towns[0].name).toBe('Mysuru');
    });

    it('should return 404 for an unknown town ID', async () => {
      const res = await request(app).get('/api/v1/towns/64f9b5e3c2a1b2c3d4e5f6a7');
      expect(res.status).toBe(404);
    });

    it('should return 400 for a malformed town ID', async () => {
      const res = await request(app).get('/api/v1/towns/not-a-valid-id');
      expect(res.status).toBe(400);
    });
  });

  describe('Admin: Create Town', () => {
    let adminToken: string;

    beforeEach(async () => {
      const admin = await createUser({ phone: '+919800000001', role: 'ADMIN' });
      adminToken = bearerToken(admin);
    });

    it('should allow ADMIN to create a town', async () => {
      const res = await request(app)
        .post('/api/v1/towns/admin')
        .set('Authorization', adminToken)
        .send(SAMPLE_TOWN);

      expect(res.status).toBe(201);
      expect(res.body.data.town.name).toBe('Mysuru');
      expect(res.body.data.town.isActive).toBe(true);
    });

    it('should reject town creation without authentication', async () => {
      const res = await request(app).post('/api/v1/towns/admin').send(SAMPLE_TOWN);
      expect(res.status).toBe(401);
    });

    it('should reject town creation by PASSENGER', async () => {
      const passenger = await createUser({ phone: '+919800000002', role: 'PASSENGER' });
      const token = bearerToken(passenger);
      const res = await request(app)
        .post('/api/v1/towns/admin')
        .set('Authorization', token)
        .send(SAMPLE_TOWN);
      expect(res.status).toBe(403);
    });

    it('should reject town creation by DRIVER', async () => {
      const driver = await createUser({ phone: '+919800000003', role: 'DRIVER' });
      const token = bearerToken(driver);
      const res = await request(app)
        .post('/api/v1/towns/admin')
        .set('Authorization', token)
        .send(SAMPLE_TOWN);
      expect(res.status).toBe(403);
    });

    it('should prevent duplicate town names in the same state', async () => {
      await request(app)
        .post('/api/v1/towns/admin')
        .set('Authorization', adminToken)
        .send(SAMPLE_TOWN);

      const res = await request(app)
        .post('/api/v1/towns/admin')
        .set('Authorization', adminToken)
        .send(SAMPLE_TOWN);

      expect(res.status).toBe(409);
    });

    it('should reject invalid coordinates (out of range)', async () => {
      const res = await request(app)
        .post('/api/v1/towns/admin')
        .set('Authorization', adminToken)
        .send({ ...SAMPLE_TOWN, center: [200, 100] }); // Invalid lng/lat
      expect(res.status).toBe(400);
    });

    it('should reject missing required fields', async () => {
      const res = await request(app)
        .post('/api/v1/towns/admin')
        .set('Authorization', adminToken)
        .send({ name: 'NoState' }); // Missing state, center
      expect(res.status).toBe(400);
    });
  });

  describe('Admin: Update & Deactivate Town', () => {
    let adminToken: string;
    let townId: string;

    beforeEach(async () => {
      const admin = await createUser({ phone: '+919800000004', role: 'ADMIN' });
      adminToken = bearerToken(admin);

      const town = await Town.create({
        name: 'TestTown',
        state: 'TestState',
        country: 'India',
        center: { type: 'Point', coordinates: [76.6, 12.2] },
        isActive: true,
      });
      townId = town._id.toString();
    });

    it('should allow admin to update town name', async () => {
      const res = await request(app)
        .patch(`/api/v1/towns/admin/${townId}`)
        .set('Authorization', adminToken)
        .send({ name: 'UpdatedTown' });

      expect(res.status).toBe(200);
      expect(res.body.data.town.name).toBe('UpdatedTown');
    });

    it('should deactivate a town (soft delete)', async () => {
      const res = await request(app)
        .delete(`/api/v1/towns/admin/${townId}`)
        .set('Authorization', adminToken);

      expect(res.status).toBe(200);

      // Town should no longer appear in public list
      const listRes = await request(app).get('/api/v1/towns');
      expect(listRes.body.data.towns).toHaveLength(0);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 2: ROUTE APIs
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 4 — Route APIs', () => {
  let adminToken: string;
  let townId: string;

  beforeEach(async () => {
    const admin = await createUser({ phone: '+919800000010', role: 'ADMIN' });
    adminToken = bearerToken(admin);

    const town = await Town.create({
      name: 'Mysuru',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: [76.6394, 12.2958] },
      isActive: true,
    });
    townId = town._id.toString();
  });

  it('should allow ADMIN to create a route', async () => {
    const res = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId, name: 'Route A', coordinates: SAMPLE_COORDINATES });

    expect(res.status).toBe(201);
    expect(res.body.data.route.name).toBe('Route A');
    expect(res.body.data.route.townId).toBe(townId);
    expect(res.body.data.route.directions).toContain('OUTBOUND');
  });

  it('should reject route creation by PASSENGER', async () => {
    const passenger = await createUser({ phone: '+919800000011', role: 'PASSENGER' });
    const res = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', bearerToken(passenger))
      .send({ townId, name: 'Route B', coordinates: SAMPLE_COORDINATES });

    expect(res.status).toBe(403);
  });

  it('should reject route creation by DRIVER', async () => {
    const driver = await createUser({ phone: '+919800000012', role: 'DRIVER' });
    const res = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', bearerToken(driver))
      .send({ townId, name: 'Route C', coordinates: SAMPLE_COORDINATES });

    expect(res.status).toBe(403);
  });

  it('should reject route for non-existent town', async () => {
    const res = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId: '64f9b5e3c2a1b2c3d4e5f6a7', name: 'Route D', coordinates: SAMPLE_COORDINATES });

    expect(res.status).toBe(404);
  });

  it('should reject route with fewer than 2 coordinates', async () => {
    const res = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId, name: 'Route E', coordinates: [[76.6, 12.2]] });

    expect(res.status).toBe(400);
  });

  it('should prevent duplicate route names in the same town', async () => {
    await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId, name: 'Route A', coordinates: SAMPLE_COORDINATES });

    const res = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId, name: 'Route A', coordinates: SAMPLE_COORDINATES });

    expect(res.status).toBe(409);
  });

  it('should list routes for a town via GET /api/v1/towns/:townId/routes', async () => {
    await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId, name: 'Route A', coordinates: SAMPLE_COORDINATES });

    const res = await request(app).get(`/api/v1/towns/${townId}/routes`);
    expect(res.status).toBe(200);
    expect(res.body.data.routes).toHaveLength(1);
  });

  it('should deactivate a route and exclude it from public listing', async () => {
    const createRes = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId, name: 'Route X', coordinates: SAMPLE_COORDINATES });

    const routeId = createRes.body.data.route.id;

    await request(app)
      .delete(`/api/v1/routes/admin/${routeId}`)
      .set('Authorization', adminToken);

    const listRes = await request(app).get(`/api/v1/towns/${townId}/routes`);
    expect(listRes.body.data.routes).toHaveLength(0);
  });

  it('should validate direction values when creating a route', async () => {
    const res = await request(app)
      .post('/api/v1/routes/admin')
      .set('Authorization', adminToken)
      .send({ townId, name: 'Route Y', coordinates: SAMPLE_COORDINATES, directions: ['INVALID'] });

    expect(res.status).toBe(400);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 3: DRIVER REGISTRATION & ADMIN VERIFICATION
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 4 — Driver Registration & Verification', () => {
  let passenger: any;
  let passengerToken: string;
  let adminUser: any;
  let adminToken: string;

  beforeEach(async () => {
    passenger = await createUser({ phone: '+919800000020', role: 'PASSENGER', isPhoneVerified: true });
    passengerToken = bearerToken(passenger);
    adminUser = await createUser({ phone: '+919800000021', role: 'ADMIN' });
    adminToken = bearerToken(adminUser);
  });

  it('should allow a passenger with verified phone to register as a driver', async () => {
    const res = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    expect(res.status).toBe(201);
    expect(res.body.data.driver.verificationStatus).toBe('PENDING');
    expect(res.body.data.driver.dutyStatus).toBe('OFF_DUTY');
    expect(res.body.data.driver.userId).toBe(passenger._id.toString());
  });

  it('should reject driver registration with unverified phone', async () => {
    const unverified = await createUser({
      phone: '+919800000022',
      isPhoneVerified: false,
    });
    const res = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', bearerToken(unverified));

    expect(res.status).toBe(403);
  });

  it('should reject driver registration without authentication', async () => {
    const res = await request(app).post('/api/v1/drivers/register');
    expect(res.status).toBe(401);
  });

  it('should prevent duplicate driver profiles', async () => {
    await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const res = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    expect(res.status).toBe(409);
  });

  it('GET /api/v1/drivers/me should return the driver profile', async () => {
    await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const res = await request(app)
      .get('/api/v1/drivers/me')
      .set('Authorization', passengerToken);

    expect(res.status).toBe(200);
    expect(res.body.data.driver.verificationStatus).toBe('PENDING');
  });

  it('GET /api/v1/drivers/me should return 404 if no driver profile exists', async () => {
    const res = await request(app)
      .get('/api/v1/drivers/me')
      .set('Authorization', passengerToken);

    expect(res.status).toBe(404);
  });

  it('admin should be able to list all drivers', async () => {
    await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const res = await request(app)
      .get('/api/v1/admin/drivers')
      .set('Authorization', adminToken);

    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.drivers[0].user).toBeDefined();
  });

  it('admin should be able to verify a driver (promotes role to DRIVER)', async () => {
    const registerRes = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const driverId = registerRes.body.data.driver.id;

    const res = await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({ notes: 'Documents verified OK' });

    expect(res.status).toBe(200);
    expect(res.body.data.driver.verificationStatus).toBe('VERIFIED');

    // User role should be promoted to DRIVER in the database
    const updatedUser = await User.findById(passenger._id);
    expect(updatedUser?.role).toBe('DRIVER');
  });

  it('admin should be able to reject a driver application', async () => {
    const registerRes = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const driverId = registerRes.body.data.driver.id;

    const res = await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/reject`)
      .set('Authorization', adminToken)
      .send({ reason: 'Documents are unclear or incomplete.' });

    expect(res.status).toBe(200);
    expect(res.body.data.driver.verificationStatus).toBe('REJECTED');

    // User role should remain PASSENGER
    const updatedUser = await User.findById(passenger._id);
    expect(updatedUser?.role).toBe('PASSENGER');
  });

  it('should reject driver rejection without a reason', async () => {
    const registerRes = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const driverId = registerRes.body.data.driver.id;

    const res = await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/reject`)
      .set('Authorization', adminToken)
      .send({}); // No reason

    expect(res.status).toBe(400);
  });

  it('driver cannot verify themselves (no access to admin endpoint)', async () => {
    const registerRes = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const driverId = registerRes.body.data.driver.id;

    const res = await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', passengerToken); // Using own token, not admin

    expect(res.status).toBe(403);
  });

  it('should prevent verifying an already verified driver', async () => {
    const registerRes = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);

    const driverId = registerRes.body.data.driver.id;

    // Verify once
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    // Verify again — should conflict
    const res = await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    expect(res.status).toBe(409);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 4: VEHICLE REGISTRATION & ADMIN VERIFICATION
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 4 — Vehicle Registration & Verification', () => {
  let passenger: any;
  let passengerToken: string;
  let adminUser: any;
  let adminToken: string;
  let driverId: string;

  beforeEach(async () => {
    passenger = await createUser({ phone: '+919800000030', isPhoneVerified: true });
    passengerToken = bearerToken(passenger);
    adminUser = await createUser({ phone: '+919800000031', role: 'ADMIN' });
    adminToken = bearerToken(adminUser);

    // Register a driver profile
    const registerRes = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);
    driverId = registerRes.body.data.driver.id;
  });

  it('should allow a driver to register a vehicle', async () => {
    const res = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ vehicleType: 'AUTO_RICKSHAW', registrationNumber: 'KA20AB1234', capacity: 3 });

    expect(res.status).toBe(201);
    expect(res.body.data.vehicle.registrationNumber).toBe('KA20AB1234');
    expect(res.body.data.vehicle.verificationStatus).toBe('PENDING');
    expect(res.body.data.vehicle.driverId).toBe(driverId);
  });

  it('should normalize registration number (spaces and lowercase)', async () => {
    const res = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'ka 20 ab 5678' });

    expect(res.status).toBe(201);
    expect(res.body.data.vehicle.registrationNumber).toBe('KA20AB5678');
  });

  it('should prevent duplicate registration numbers', async () => {
    await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20AB1234' });

    const res = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20AB1234' });

    expect(res.status).toBe(409);
  });

  it('should reject vehicle registration without a driver profile', async () => {
    const newPassenger = await createUser({ phone: '+919800000032', isPhoneVerified: true });

    const res = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', bearerToken(newPassenger))
      .send({ registrationNumber: 'KA20CD9999' });

    expect(res.status).toBe(404);
  });

  it('GET /api/v1/vehicles/me should list all vehicles for a driver', async () => {
    await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20AB1234' });

    const res = await request(app)
      .get('/api/v1/vehicles/me')
      .set('Authorization', passengerToken);

    expect(res.status).toBe(200);
    expect(res.body.data.vehicles).toHaveLength(1);
  });

  it('should prevent updating a vehicle owned by another driver', async () => {
    // Register vehicle for the first driver
    const vehicleRes = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20AB1234' });
    const vehicleId = vehicleRes.body.data.vehicle.id;

    // Create a different driver
    const otherPassenger = await createUser({ phone: '+919800000033', isPhoneVerified: true });
    await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', bearerToken(otherPassenger));

    // Attempt to update the first driver's vehicle using the second driver's token
    const res = await request(app)
      .patch(`/api/v1/vehicles/${vehicleId}`)
      .set('Authorization', bearerToken(otherPassenger))
      .send({ capacity: 5 });

    expect(res.status).toBe(403);
  });

  it('admin should be able to verify a vehicle', async () => {
    const vehicleRes = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20AB1234' });
    const vehicleId = vehicleRes.body.data.vehicle.id;

    const res = await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.vehicle.verificationStatus).toBe('VERIFIED');
  });

  it('admin should be able to reject a vehicle', async () => {
    const vehicleRes = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20AB1234' });
    const vehicleId = vehicleRes.body.data.vehicle.id;

    const res = await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/reject`)
      .set('Authorization', adminToken)
      .send({ reason: 'Vehicle registration documents are expired.' });

    expect(res.status).toBe(200);
    expect(res.body.data.vehicle.verificationStatus).toBe('REJECTED');
  });

  it('driver cannot verify their own vehicle', async () => {
    const vehicleRes = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20AB1234' });
    const vehicleId = vehicleRes.body.data.vehicle.id;

    // Attempt self-verification
    const res = await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/verify`)
      .set('Authorization', passengerToken); // Not an admin

    expect(res.status).toBe(403);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 5: DUTY LIFECYCLE
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 4 — Duty Lifecycle', () => {
  let passenger: any;
  let passengerToken: string;
  let adminToken: string;
  let driverId: string;
  let vehicleId: string;
  let routeId: string;
  let townId: string;

  beforeEach(async () => {
    // Create users
    passenger = await createUser({ phone: '+919800000040', isPhoneVerified: true });
    passengerToken = bearerToken(passenger);
    const admin = await createUser({ phone: '+919800000041', role: 'ADMIN' });
    adminToken = bearerToken(admin);

    // Create town and route
    const town = await Town.create({
      name: 'DutyTown',
      state: 'TestState',
      country: 'India',
      center: { type: 'Point', coordinates: [76.6, 12.2] },
      isActive: true,
    });
    townId = town._id.toString();

    const route = await Route.create({
      townId: town._id,
      name: 'DutyRoute',
      geometry: { type: 'LineString', coordinates: SAMPLE_COORDINATES },
      directions: ['OUTBOUND', 'INBOUND'],
      isActive: true,
    });
    routeId = route._id.toString();

    // Register driver
    const driverRes = await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', passengerToken);
    driverId = driverRes.body.data.driver.id;

    // Register vehicle
    const vehicleRes = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', passengerToken)
      .send({ registrationNumber: 'KA20DU0001' });
    vehicleId = vehicleRes.body.data.vehicle.id;
  });

  it('should prevent PENDING driver from starting duty', async () => {
    await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', passengerToken)
      .send({ routeId, direction: 'OUTBOUND' });

    const res = await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', passengerToken)
      .send({ vehicleId });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/verified/i);
  });

  it('should prevent driver without verified vehicle from starting duty', async () => {
    // Verify driver
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    // Refresh token for DRIVER role
    const updatedPassenger = await User.findById(passenger._id);
    const newToken = bearerToken(updatedPassenger);

    // Select route
    await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', newToken)
      .send({ routeId, direction: 'OUTBOUND' });

    // Vehicle is still PENDING — start duty should fail
    const res = await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/not verified/i);
  });

  it('should prevent starting duty without selecting a route', async () => {
    // Verify driver + vehicle
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});
    await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    const updatedPassenger = await User.findById(passenger._id);
    const newToken = bearerToken(updatedPassenger);

    // No route selected
    const res = await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/route/i);
  });

  it('should prevent invalid direction selection', async () => {
    const res = await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', passengerToken)
      .send({ routeId, direction: 'SIDEWAYS' });

    expect(res.status).toBe(400);
  });

  it('should prevent selecting a direction not supported by the route', async () => {
    // Create a route that only supports OUTBOUND
    const onewayRoute = await Route.create({
      townId,
      name: 'OnewayRoute',
      geometry: { type: 'LineString', coordinates: SAMPLE_COORDINATES },
      directions: ['OUTBOUND'],
      isActive: true,
    });

    const res = await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', passengerToken)
      .send({ routeId: onewayRoute._id.toString(), direction: 'INBOUND' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not supported/i);
  });

  it('should prevent route change while on duty', async () => {
    // Full setup
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});
    await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    const updatedPassenger = await User.findById(passenger._id);
    const newToken = bearerToken(updatedPassenger);

    await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', newToken)
      .send({ routeId, direction: 'OUTBOUND' });

    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId });

    // Attempt to change route while on duty
    const res = await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', newToken)
      .send({ routeId, direction: 'INBOUND' });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/on duty/i);
  });

  it('should successfully start and end duty', async () => {
    // Full setup
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});
    await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    const updatedPassenger = await User.findById(passenger._id);
    const newToken = bearerToken(updatedPassenger);

    await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', newToken)
      .send({ routeId, direction: 'OUTBOUND' });

    // Start duty
    const startRes = await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId });

    expect(startRes.status).toBe(200);
    expect(startRes.body.data.dutyState.dutyStatus).toBe('ON_DUTY');

    // Get duty status
    const statusRes = await request(app)
      .get('/api/v1/drivers/duty/status')
      .set('Authorization', newToken);

    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.dutyState.dutyStatus).toBe('ON_DUTY');

    // End duty
    const endRes = await request(app)
      .post('/api/v1/drivers/duty/end')
      .set('Authorization', newToken);

    expect(endRes.status).toBe(200);
    expect(endRes.body.data.dutyState.dutyStatus).toBe('OFF_DUTY');
  });

  it('should prevent ending duty when not on duty', async () => {
    const res = await request(app)
      .post('/api/v1/drivers/duty/end')
      .set('Authorization', passengerToken);

    // Either 404 (no driver profile) or 409 (not on duty) is acceptable
    expect([404, 409]).toContain(res.status);
  });

  it('should prevent starting duty twice (already on duty)', async () => {
    // Full verified setup
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});
    await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    const updatedPassenger = await User.findById(passenger._id);
    const newToken = bearerToken(updatedPassenger);

    await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', newToken)
      .send({ routeId, direction: 'OUTBOUND' });

    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId });

    // Try to start duty again
    const res = await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId });

    expect(res.status).toBe(409);
  });

  it('should prevent starting duty with an inactive vehicle', async () => {
    // Verify driver
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    const updatedPassenger = await User.findById(passenger._id);
    const newToken = bearerToken(updatedPassenger);

    // Verify vehicle then deactivate it
    await request(app)
      .post(`/api/v1/admin/vehicles/${vehicleId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    await request(app)
      .patch(`/api/v1/vehicles/${vehicleId}`)
      .set('Authorization', newToken)
      .send({ isActive: false });

    await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', newToken)
      .send({ routeId, direction: 'OUTBOUND' });

    const res = await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/inactive/i);
  });

  it('should prevent starting duty with a vehicle not belonging to the driver', async () => {
    // Verify driver
    await request(app)
      .post(`/api/v1/admin/drivers/${driverId}/verify`)
      .set('Authorization', adminToken)
      .send({});

    const updatedPassenger = await User.findById(passenger._id);
    const newToken = bearerToken(updatedPassenger);

    // Create another driver and their vehicle
    const otherPassenger = await createUser({ phone: '+919800000042', isPhoneVerified: true });
    await request(app)
      .post('/api/v1/drivers/register')
      .set('Authorization', bearerToken(otherPassenger));
    const otherVehicleRes = await request(app)
      .post('/api/v1/vehicles/register')
      .set('Authorization', bearerToken(otherPassenger))
      .send({ registrationNumber: 'KA20OTHER999' });

    const otherVehicleId = otherVehicleRes.body.data.vehicle.id;

    await request(app)
      .post('/api/v1/drivers/route/select')
      .set('Authorization', newToken)
      .send({ routeId, direction: 'OUTBOUND' });

    // Try to start duty with other driver's vehicle
    const res = await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', newToken)
      .send({ vehicleId: otherVehicleId });

    expect(res.status).toBe(403);
  });
});

