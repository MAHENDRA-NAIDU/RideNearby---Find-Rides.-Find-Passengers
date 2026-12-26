/**
 * Milestone 5 Integration Tests — Live GPS Tracking, Location Freshness,
 * Passenger Waiting Pins & Relevance Matching.
 */
import request from 'supertest';
import app from '../src/app';
import { User } from '../src/models/User';
import { Driver } from '../src/models/Driver';
import { Vehicle } from '../src/models/Vehicle';
import { Town } from '../src/models/Town';
import { Route } from '../src/models/Route';
import { WaitingPin } from '../src/models/WaitingPin';
import { VehicleLocation } from '../src/models/VehicleLocation';
import { TokenService } from '../src/services/tokenService';
import { config } from '../src/config';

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

// Udupi town center & coordinates
const UDUPI_CENTER: [number, number] = [74.7421, 13.3409]; // [lng, lat]
const NEAR_TOWN_POINT: [number, number] = [74.743, 13.3415];
const DISTANT_POINT: [number, number] = [76.6394, 12.2958]; // Mysuru (far away)

// Town polygon geofence boundary around Udupi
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

// ─── Setup & Teardown ─────────────────────────────────────────────────────────

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Driver.deleteMany({}),
    Vehicle.deleteMany({}),
    Town.deleteMany({}),
    Route.deleteMany({}),
    WaitingPin.deleteMany({}),
    VehicleLocation.deleteMany({}),
  ]);
});

afterEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Driver.deleteMany({}),
    Vehicle.deleteMany({}),
    Town.deleteMany({}),
    Route.deleteMany({}),
    WaitingPin.deleteMany({}),
    VehicleLocation.deleteMany({}),
  ]);
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 1: LIVE VEHICLE GPS TRACKING & VALIDATION
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 5 — Live Vehicle GPS Tracking', () => {
  let driverUser: any;
  let driverToken: string;
  let driverId: string;
  let vehicleId: string;
  let townId: string;
  let routeId: string;

  beforeEach(async () => {
    // 1. Create town with boundary
    const town = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      boundary: UDUPI_BOUNDARY,
      isActive: true,
    });
    townId = town._id.toString();

    // 2. Create route
    const route = await Route.create({
      townId: town._id,
      name: 'Service Bus Stand to Malpe',
      geometry: {
        type: 'LineString',
        coordinates: [
          [74.7421, 13.3409],
          [74.73, 13.35],
          [74.71, 13.36],
        ],
      },
      directions: ['OUTBOUND', 'INBOUND'],
      isActive: true,
    });
    routeId = route._id.toString();

    // 3. Create driver user & verified driver profile
    driverUser = await createUser({ phone: '+919870000001', role: 'DRIVER', isPhoneVerified: true });
    driverToken = bearerToken(driverUser);

    const driver = await Driver.create({
      userId: driverUser._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'OFF_DUTY',
      selectedRouteId: route._id,
      selectedDirection: 'OUTBOUND',
    });
    driverId = driver._id.toString();

    // 4. Create vehicle
    const vehicle = await Vehicle.create({
      driverId: driver._id,
      vehicleType: 'AUTO_RICKSHAW',
      registrationNumber: 'KA20AB1111',
      capacity: 3,
      verificationStatus: 'VERIFIED',
      isActive: true,
    });
    vehicleId = vehicle._id.toString();
  });

  it('should reject location update if driver is OFF_DUTY', async () => {
    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId,
        coordinates: NEAR_TOWN_POINT,
        heading: 90,
        speed: 25,
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/ON_DUTY/i);
  });

  it('should accept valid location update when driver is ON_DUTY with assigned vehicle', async () => {
    // Put driver on duty with vehicle
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', driverToken)
      .send({ vehicleId });

    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId,
        coordinates: NEAR_TOWN_POINT,
        heading: 90,
        speed: 25,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.location.vehicleId).toBe(vehicleId);
    expect(res.body.data.location.location.coordinates).toEqual(NEAR_TOWN_POINT);
    expect(res.body.data.location.isFresh).toBe(true);

    // Verify single-document upsert and breadcrumb history
    const dbLoc = await VehicleLocation.findOne({ vehicleId });
    expect(dbLoc).not.toBeNull();
    expect(dbLoc?.recentBreadcrumbs.length).toBe(1);
  });

  it('should reject location update for a vehicle not assigned to the active duty session', async () => {
    // Register a second vehicle for the driver
    const vehicle2 = await Vehicle.create({
      driverId,
      vehicleType: 'AUTO_RICKSHAW',
      registrationNumber: 'KA20CD2222',
      verificationStatus: 'VERIFIED',
      isActive: true,
    });

    // Start duty with vehicle 1
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', driverToken)
      .send({ vehicleId });

    // Try updating location for vehicle 2
    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId: vehicle2._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/assigned to your active duty session/i);
  });

  it('should reject location update for a vehicle owned by another driver', async () => {
    // Start duty
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', driverToken)
      .send({ vehicleId });

    // Another driver's vehicle
    const otherUser = await createUser({ phone: '+919870000002', role: 'DRIVER', isPhoneVerified: true });
    const otherDriver = await Driver.create({
      userId: otherUser._id,
      verificationStatus: 'VERIFIED',
    });
    const otherVehicle = await Vehicle.create({
      driverId: otherDriver._id,
      registrationNumber: 'KA20ZZ9999',
      verificationStatus: 'VERIFIED',
    });

    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId: otherVehicle._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });

    expect(res.status).toBe(403);
  });

  it('should reject coordinates outside the town geofence boundary', async () => {
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', driverToken)
      .send({ vehicleId });

    // Send coordinates in Mysuru (outside Udupi geofence)
    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId,
        coordinates: DISTANT_POINT,
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/boundary/i);
  });

  it('should reject future GPS timestamps', async () => {
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', driverToken)
      .send({ vehicleId });

    const futureTime = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId,
        coordinates: NEAR_TOWN_POINT,
        recordedAt: futureTime,
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/future/i);
  });

  it('should reject outdated GPS timestamps (older than max age threshold)', async () => {
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', driverToken)
      .send({ vehicleId });

    const oldTime = new Date(Date.now() - 20 * 60 * 1000).toISOString(); // 20 mins ago
    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId,
        coordinates: NEAR_TOWN_POINT,
        recordedAt: oldTime,
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/outdated/i);
  });

  it('should reject invalid coordinate ranges (e.g. lat > 90)', async () => {
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', driverToken)
      .send({ vehicleId });

    const res = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({
        vehicleId,
        coordinates: [74.74, 999], // Invalid lat
      });

    expect(res.status).toBe(400);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 2: LOCATION FRESHNESS & PASSENGER VEHICLE DISCOVERY
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 5 — Location Freshness & Discovery', () => {
  let townId: string;
  let driverUser: any;
  let driverToken: string;
  let vehicleId: string;

  beforeEach(async () => {
    const town = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      isActive: true,
    });
    townId = town._id.toString();

    const route = await Route.create({
      townId: town._id,
      name: 'Main Route',
      geometry: { type: 'LineString', coordinates: [[74.74, 13.34], [74.75, 13.35]] },
      directions: ['OUTBOUND'],
      isActive: true,
    });

    driverUser = await createUser({ phone: '+919870000010', role: 'DRIVER', isPhoneVerified: true });
    driverToken = bearerToken(driverUser);

    const driver = await Driver.create({
      userId: driverUser._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'ON_DUTY',
      selectedRouteId: route._id,
      selectedDirection: 'OUTBOUND',
    });

    const vehicle = await Vehicle.create({
      driverId: driver._id,
      vehicleType: 'AUTO_RICKSHAW',
      registrationNumber: 'KA20AB3333',
      capacity: 3,
      verificationStatus: 'VERIFIED',
      isActive: true,
    });
    vehicleId = vehicle._id.toString();

    // Bind driver activeVehicleId
    driver.activeVehicleId = vehicle._id;
    await driver.save();
  });

  it('should classify fresh locations as FRESH', async () => {
    await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId, coordinates: NEAR_TOWN_POINT });

    const res = await request(app).get(`/api/v1/locations/vehicle/${vehicleId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.location.isFresh).toBe(true);
    expect(res.body.data.location.locationStatus).toBe('FRESH');
  });

  it('should exclude stale locations from town-wide public discovery', async () => {
    // Insert a location ping with recordedAt = 5 minutes ago (exceeds 2-minute freshness)
    await VehicleLocation.create({
      vehicleId,
      driverId: (await Driver.findOne({ activeVehicleId: vehicleId }))?._id,
      townId,
      location: { type: 'Point', coordinates: NEAR_TOWN_POINT },
      recordedAt: new Date(Date.now() - 5 * 60 * 1000),
      isOnline: true,
    });

    const res = await request(app).get(`/api/v1/locations/town/${townId}`);
    expect(res.status).toBe(200);
    // Should NOT appear in active vehicles list because it is stale
    expect(res.body.data.vehicles).toHaveLength(0);
  });

  it('should return safe public DTOs without driver phone number or private IDs', async () => {
    await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId, coordinates: NEAR_TOWN_POINT, heading: 45, speed: 20 });

    const res = await request(app).get(`/api/v1/locations/town/${townId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.vehicles).toHaveLength(1);

    const v = res.body.data.vehicles[0];
    expect(v.vehicleId).toBe(vehicleId);
    expect(v.vehicleType).toBe('AUTO_RICKSHAW');
    expect(v.registrationNumber).toBe('KA20AB3333');
    expect(v.locationStatus).toBe('FRESH');
    // Privacy checks
    expect(v.phoneNumber).toBeUndefined();
    expect(v.driverPhone).toBeUndefined();
    expect(v.userId).toBeUndefined();
  });

  it('should support nearby vehicle discovery within radius', async () => {
    await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId, coordinates: NEAR_TOWN_POINT });

    // Query nearby
    const res = await request(app).get(
      `/api/v1/locations/nearby?townId=${townId}&lng=${UDUPI_CENTER[0]}&lat=${UDUPI_CENTER[1]}&radius=3000`
    );

    expect(res.status).toBe(200);
    expect(res.body.data.vehicles).toHaveLength(1);
    expect(res.body.data.vehicles[0].vehicleId).toBe(vehicleId);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 3: PASSENGER WAITING PINS
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 5 — Passenger Waiting Pins', () => {
  let passengerUser: any;
  let passengerToken: string;
  let townId: string;

  beforeEach(async () => {
    const town = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      boundary: UDUPI_BOUNDARY,
      isActive: true,
    });
    townId = town._id.toString();

    passengerUser = await createUser({ phone: '+919870000020', role: 'PASSENGER', isPhoneVerified: true });
    passengerToken = bearerToken(passengerUser);
  });

  it('should allow passenger to place a temporary waiting pin', async () => {
    const res = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({
        townId,
        coordinates: NEAR_TOWN_POINT,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.pin.status).toBe('ACTIVE');
    expect(res.body.data.pin.townId).toBe(townId);
    expect(res.body.data.pin.remainingSeconds).toBeGreaterThan(0);
    expect(res.body.data.pin.location.coordinates).toEqual(NEAR_TOWN_POINT);
  });

  it('should reject pin with invalid coordinates', async () => {
    const res = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({
        townId,
        coordinates: [200, 100], // Out of range
      });

    expect(res.status).toBe(400);
  });

  it('should reject pin for non-existent town', async () => {
    const res = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({
        townId: '64f9b5e3c2a1b2c3d4e5f6a7',
        coordinates: NEAR_TOWN_POINT,
      });

    expect(res.status).toBe(404);
  });

  it('should reject pin placed outside town geofence boundary', async () => {
    const res = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({
        townId,
        coordinates: DISTANT_POINT, // Mysuru coordinates (outside Udupi boundary)
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/boundary/i);
  });

  it('should prevent multiple active pins for the same passenger', async () => {
    // First pin
    await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId, coordinates: NEAR_TOWN_POINT });

    // Second pin should be rejected with 409 Conflict
    const res = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId, coordinates: NEAR_TOWN_POINT });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already have an active waiting pin/i);
  });

  it('should allow passenger to cancel their own active pin', async () => {
    const createRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId, coordinates: NEAR_TOWN_POINT });

    const pinId = createRes.body.data.pin.id;

    const cancelRes = await request(app)
      .delete(`/api/v1/pins/${pinId}`)
      .set('Authorization', passengerToken);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.pin.status).toBe('CANCELLED');

    // After cancellation, passenger can place a new pin
    const newPinRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId, coordinates: NEAR_TOWN_POINT });

    expect(newPinRes.status).toBe(201);
  });

  it('should prevent another passenger from cancelling someone elses pin', async () => {
    const createRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId, coordinates: NEAR_TOWN_POINT });

    const pinId = createRes.body.data.pin.id;

    // Create second passenger
    const otherPassenger = await createUser({ phone: '+919870000021', role: 'PASSENGER', isPhoneVerified: true });
    const otherToken = bearerToken(otherPassenger);

    const cancelRes = await request(app)
      .delete(`/api/v1/pins/${pinId}`)
      .set('Authorization', otherToken);

    expect(cancelRes.status).toBe(403);
    expect(cancelRes.body.message).toMatch(/only cancel your own/i);
  });

  it('should exclude expired pins from active discovery', async () => {
    // Create an expired pin directly in DB
    await WaitingPin.create({
      passengerId: passengerUser._id,
      townId,
      location: { type: 'Point', coordinates: NEAR_TOWN_POINT },
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() - 60 * 1000), // Expired 1 min ago
    });

    const res = await request(app)
      .get(`/api/v1/pins/nearby?townId=${townId}`)
      .set('Authorization', passengerToken);

    expect(res.status).toBe(200);
    expect(res.body.data.pins).toHaveLength(0);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 4: DRIVER AND PASSENGER RELEVANCE MATCHING
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 5 — Driver and Passenger Relevance Matching', () => {
  let townId: string;
  let driverUser: any;
  let driverToken: string;
  let vehicleId: string;
  let passengerToken: string;

  beforeEach(async () => {
    const town = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      isActive: true,
    });
    townId = town._id.toString();

    const route = await Route.create({
      townId: town._id,
      name: 'City Bus Stand to Tiger Circle',
      geometry: { type: 'LineString', coordinates: [UDUPI_CENTER, NEAR_TOWN_POINT] },
      directions: ['OUTBOUND', 'INBOUND'],
      isActive: true,
    });

    driverUser = await createUser({ phone: '+919870000030', role: 'DRIVER', isPhoneVerified: true });
    driverToken = bearerToken(driverUser);

    const driver = await Driver.create({
      userId: driverUser._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'ON_DUTY',
      selectedRouteId: route._id,
      selectedDirection: 'OUTBOUND',
    });

    const vehicle = await Vehicle.create({
      driverId: driver._id,
      vehicleType: 'AUTO_RICKSHAW',
      registrationNumber: 'KA20AB7777',
      capacity: 3,
      verificationStatus: 'VERIFIED',
      isActive: true,
    });
    vehicleId = vehicle._id.toString();

    driver.activeVehicleId = vehicle._id;
    await driver.save();

    // Passenger
    const passenger = await createUser({ phone: '+919870000031', role: 'PASSENGER', isPhoneVerified: true });
    passengerToken = bearerToken(passenger);
  });

  it('should match nearby on-duty driver for a waiting pin', async () => {
    // 1. Driver transmits fresh location
    await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId, coordinates: NEAR_TOWN_POINT, heading: 90, speed: 30 });

    // 2. Passenger places waiting pin close by
    const pinRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId, coordinates: UDUPI_CENTER });

    const pinId = pinRes.body.data.pin.id;

    // 3. Query relevance matches
    const matchRes = await request(app)
      .get(`/api/v1/pins/${pinId}/matches`)
      .set('Authorization', passengerToken);

    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data.matches).toHaveLength(1);

    const match = matchRes.body.data.matches[0];
    expect(match.vehicleId).toBe(vehicleId);
    expect(match.registrationNumber).toBe('KA20AB7777');
    expect(match.distanceMeters).toBeGreaterThan(0);
    expect(match.distanceMeters).toBeLessThan(3000);
  });

  it('should exclude off-duty drivers from matching', async () => {
    // Driver transmits location
    await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId, coordinates: NEAR_TOWN_POINT });

    // Driver goes OFF_DUTY
    await request(app)
      .post('/api/v1/drivers/duty/end')
      .set('Authorization', driverToken);

    // Passenger places pin
    const pinRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId, coordinates: UDUPI_CENTER });

    const pinId = pinRes.body.data.pin.id;

    const matchRes = await request(app)
      .get(`/api/v1/pins/${pinId}/matches`)
      .set('Authorization', passengerToken);

    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data.matches).toHaveLength(0);
  });

  it('should exclude drivers operating in a different town', async () => {
    // Create second town (Mysuru)
    const otherTown = await Town.create({
      name: 'Mysuru',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: DISTANT_POINT },
      isActive: true,
    });

    // Passenger places pin in Mysuru
    const pinRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passengerToken)
      .send({ townId: otherTown._id.toString(), coordinates: DISTANT_POINT });

    const pinId = pinRes.body.data.pin.id;

    // Driver is in Udupi
    await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId, coordinates: NEAR_TOWN_POINT });

    const matchRes = await request(app)
      .get(`/api/v1/pins/${pinId}/matches`)
      .set('Authorization', passengerToken);

    expect(matchRes.status).toBe(200);
    expect(matchRes.body.data.matches).toHaveLength(0);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 5: DUTY & LOCATION LIFECYCLE
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 5 — Duty & Location Lifecycle', () => {
  it('should reject location updates after duty has ended', async () => {
    const town = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      isActive: true,
    });

    const route = await Route.create({
      townId: town._id,
      name: 'Route 1',
      geometry: { type: 'LineString', coordinates: [UDUPI_CENTER, NEAR_TOWN_POINT] },
      directions: ['OUTBOUND'],
      isActive: true,
    });

    const driverUser = await createUser({ phone: '+919870000040', role: 'DRIVER', isPhoneVerified: true });
    const driverToken = bearerToken(driverUser);

    const driver = await Driver.create({
      userId: driverUser._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'ON_DUTY',
      selectedRouteId: route._id,
      selectedDirection: 'OUTBOUND',
    });

    const vehicle = await Vehicle.create({
      driverId: driver._id,
      vehicleType: 'AUTO_RICKSHAW',
      registrationNumber: 'KA20AB8888',
      verificationStatus: 'VERIFIED',
      isActive: true,
    });

    driver.activeVehicleId = vehicle._id;
    await driver.save();

    // 1. Live location update works while ON_DUTY
    const updateRes1 = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId: vehicle._id.toString(), coordinates: NEAR_TOWN_POINT });

    expect(updateRes1.status).toBe(200);

    // 2. End duty
    const endDutyRes = await request(app)
      .post('/api/v1/drivers/duty/end')
      .set('Authorization', driverToken);

    expect(endDutyRes.status).toBe(200);

    // 3. Location update after duty end must fail
    const updateRes2 = await request(app)
      .post('/api/v1/locations/update')
      .set('Authorization', driverToken)
      .send({ vehicleId: vehicle._id.toString(), coordinates: NEAR_TOWN_POINT });

    expect(updateRes2.status).toBe(403);
    expect(updateRes2.body.message).toMatch(/ON_DUTY/i);

    // 4. Vehicle must immediately disappear from public active vehicle discovery
    const discoveryRes = await request(app).get(`/api/v1/locations/town/${town._id.toString()}`);
    expect(discoveryRes.status).toBe(200);
    expect(discoveryRes.body.data.vehicles).toHaveLength(0);
  });
});
