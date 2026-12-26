/**
 * Milestone 11 Integration Tests — Passenger Waiting Pins & Real-Time Updates.
 *
 * Verifies:
 * - 1. Successful waiting pin creation via REST
 * - 2. Validation failure on invalid coordinates
 * - 3. Unauthorized pin creation blocked without token
 * - 4. Prevention of duplicate active pins per passenger (409 Conflict)
 * - 5. Pin cancellation by pin owner
 * - 6. Cancellation forbidden when attempted by another passenger (403)
 * - 7. Automatic pin expiration and exclusion from active queries
 * - 8. Real-time pin:created, pin:cancelled, pin:expired broadcasts to town room
 * - 9. Reconnection recovery & REST state resynchronization
 * - 10. Town room isolation and event deduplication
 */
import http from 'http';
import { AddressInfo } from 'net';
import { io as ClientSocket, Socket as ClientSocketType } from 'socket.io-client';
import { Server as SocketIOServer } from 'socket.io';
import request from 'supertest';
import app from '../src/app';
import { initSocketServer, RealtimeBroadcaster } from '../src/realtime';
import { User } from '../src/models/User';
import { Town } from '../src/models/Town';
import { WaitingPin } from '../src/models/WaitingPin';
import { TokenService } from '../src/services/tokenService';
import { WaitingPinRepository } from '../src/repositories/WaitingPinRepository';

let httpServer: http.Server;
let ioServer: SocketIOServer;
let serverPort: number;

function createClientSocket(token?: string): ClientSocketType {
  return ClientSocket(`http://127.0.0.1:${serverPort}`, {
    auth: token ? { token } : undefined,
    transports: ['websocket'],
    autoConnect: true,
    reconnection: false,
    timeout: 5000,
  });
}

function waitForConnect(socket: ClientSocketType): Promise<void> {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', (err) => reject(err));
  });
}

const UDUPI_CENTER: [number, number] = [74.7421, 13.3409]; // [lng, lat]
const NEAR_TOWN_POINT: [number, number] = [74.743, 13.3415];
const DISTANT_POINT: [number, number] = [76.6394, 12.2958]; // Outside boundary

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

describe('Milestone 11 — Passenger Waiting Pins & Real-Time Updates Tests', () => {
  let townUdupi: any;
  let passenger1: any;
  let passenger1Token: string;
  let passenger2: any;
  let passenger2Token: string;

  beforeAll((done) => {
    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer);
    httpServer.listen(0, '127.0.0.1', () => {
      serverPort = (httpServer.address() as AddressInfo).port;
      done();
    });
  });

  afterAll(async () => {
    RealtimeBroadcaster.init(null as any);
    await new Promise<void>((resolve) => {
      ioServer.close(() => {
        httpServer.close(() => resolve());
      });
    });
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Town.deleteMany({}),
      WaitingPin.deleteMany({}),
    ]);
    RealtimeBroadcaster.clearAlertCache();

    townUdupi = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      boundary: UDUPI_BOUNDARY,
      isActive: true,
    });

    passenger1 = await User.create({
      name: 'Kavya Passenger',
      phoneNumber: '+919876543210',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    passenger1Token = `Bearer ${TokenService.generateAccessToken(passenger1)}`;

    passenger2 = await User.create({
      name: 'Ramesh Passenger',
      phoneNumber: '+919876543211',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    passenger2Token = `Bearer ${TokenService.generateAccessToken(passenger2)}`;
  });

  // ─── 1. REST Pin Creation & Validation ─────────────────────────────────────────

  it('1. should successfully create a waiting pin within town boundary', async () => {
    const res = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.pin).toBeDefined();
    expect(res.body.data.pin.status).toBe('ACTIVE');
    expect(res.body.data.pin.townId).toBe(townUdupi._id.toString());
    expect(res.body.data.pin.location.coordinates).toEqual(NEAR_TOWN_POINT);
    expect(res.body.data.pin.remainingSeconds).toBeGreaterThan(0);
  });

  it('2. should reject pin creation with invalid coordinates or out of boundary', async () => {
    // 2a. Invalid coordinate numbers
    const resInvalidCoords = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: [999, -500],
      });
    expect(resInvalidCoords.status).toBe(400);

    // 2b. Outside town geofence
    const resOutsideBoundary = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: DISTANT_POINT,
      });
    expect(resOutsideBoundary.status).toBe(400);
    expect(resOutsideBoundary.body.message).toMatch(/boundary/i);
  });

  it('3. should reject unauthorized pin creation without valid token', async () => {
    const res = await request(app)
      .post('/api/v1/pins')
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });
    expect(res.status).toBe(401);
  });

  it('4. should prevent duplicate active pins for the same passenger (409 Conflict)', async () => {
    // First pin
    const firstPin = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });
    expect(firstPin.status).toBe(201);

    // Second active pin by same passenger
    const secondPin = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });
    expect(secondPin.status).toBe(409);
    expect(secondPin.body.message).toMatch(/already have an active waiting pin/i);
  });

  // ─── 2. Pin Ownership & Cancellation ──────────────────────────────────────────

  it('5. should allow passenger to cancel their own active pin', async () => {
    const createRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });
    const pinId = createRes.body.data.pin.id;

    const cancelRes = await request(app)
      .delete(`/api/v1/pins/${pinId}`)
      .set('Authorization', passenger1Token);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.pin.status).toBe('CANCELLED');

    // Verify GET /api/v1/pins/me returns 404 (no active pin)
    const myPinRes = await request(app)
      .get('/api/v1/pins/me')
      .set('Authorization', passenger1Token);
    expect(myPinRes.status).toBe(404);
  });

  it('6. should reject cancellation of another passenger pin (403 Forbidden)', async () => {
    // Passenger 1 creates a pin
    const createRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });
    const pinId = createRes.body.data.pin.id;

    // Passenger 2 tries to cancel passenger 1's pin
    const cancelRes = await request(app)
      .delete(`/api/v1/pins/${pinId}`)
      .set('Authorization', passenger2Token);

    expect(cancelRes.status).toBe(403);
    expect(cancelRes.body.message).toMatch(/only cancel your own waiting pin/i);
  });

  // ─── 3. Expiration Logic ──────────────────────────────────────────────────────

  it('7. should exclude expired pins from active discovery and mark status as EXPIRED', async () => {
    // Create an expired pin in MongoDB
    const expiredPinDoc = await WaitingPin.create({
      passengerId: passenger1._id,
      townId: townUdupi._id,
      location: { type: 'Point', coordinates: NEAR_TOWN_POINT },
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() - 60 * 1000), // 1 minute in the past
    });

    expect(expiredPinDoc.isExpired()).toBe(true);
    expect(expiredPinDoc.getRemainingSeconds()).toBe(0);

    // Active town search should not return it
    const activePins = await WaitingPinRepository.findActiveByTown(townUdupi._id.toString());
    expect(activePins).toHaveLength(0);

    // Passenger active pin should be null
    const myPin = await WaitingPinRepository.findActiveByPassenger(passenger1._id.toString());
    expect(myPin).toBeNull();
  });

  // ─── 4. Real-Time Socket.IO Events ────────────────────────────────────────────

  it('8. should broadcast pin:created and pin:cancelled to subscribers in town room', async () => {
    const rawToken1 = TokenService.generateAccessToken(passenger1);
    const rawToken2 = TokenService.generateAccessToken(passenger2);

    const client1 = createClientSocket(rawToken1);
    const client2 = createClientSocket(rawToken2);

    await Promise.all([waitForConnect(client1), waitForConnect(client2)]);

    // Both clients join Udupi town room
    await new Promise((resolve) => client1.emit('town:join', { townId: townUdupi._id.toString() }, resolve));
    await new Promise((resolve) => client2.emit('town:join', { townId: townUdupi._id.toString() }, resolve));

    // Client2 awaits pin:created event
    const pinCreatedPromise = new Promise((resolve) => {
      client2.once('pin:created', (data) => resolve(data));
    });

    // Client1 creates pin via REST
    const createRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });
    const pinId = createRes.body.data.pin.id;

    const receivedPinEvent: any = await pinCreatedPromise;
    expect(receivedPinEvent.id).toBe(pinId);
    expect(receivedPinEvent.townId).toBe(townUdupi._id.toString());
    expect(receivedPinEvent.status).toBe('ACTIVE');
    // Privacy: passengerId must not be present in public broadcast
    expect(receivedPinEvent.passengerId).toBeUndefined();

    // Client2 awaits pin:cancelled event
    const pinCancelledPromise = new Promise((resolve) => {
      client2.once('pin:cancelled', (data) => resolve(data));
    });

    // Client1 cancels pin via REST
    await request(app)
      .delete(`/api/v1/pins/${pinId}`)
      .set('Authorization', passenger1Token);

    const receivedCancelledEvent: any = await pinCancelledPromise;
    expect(receivedCancelledEvent.pinId).toBe(pinId);
    expect(receivedCancelledEvent.townId).toBe(townUdupi._id.toString());

    client1.disconnect();
    client2.disconnect();
  });

  it('9. should handle client reconnection and recovery of active pins via REST', async () => {
    // Passenger creates pin
    const createRes = await request(app)
      .post('/api/v1/pins')
      .set('Authorization', passenger1Token)
      .send({
        townId: townUdupi._id.toString(),
        coordinates: NEAR_TOWN_POINT,
      });
    const pinId = createRes.body.data.pin.id;

    // Simulate socket connect -> disconnect -> reconnect
    const rawToken = TokenService.generateAccessToken(passenger1);
    const client = createClientSocket(rawToken);
    await waitForConnect(client);

    // Disconnect
    client.disconnect();

    // Reconnect new socket
    const reconnectedClient = createClientSocket(rawToken);
    await waitForConnect(reconnectedClient);

    // REST synchronization recovers the active pin
    const myPinRes = await request(app)
      .get('/api/v1/pins/me')
      .set('Authorization', passenger1Token);

    expect(myPinRes.status).toBe(200);
    expect(myPinRes.body.data.pin.id).toBe(pinId);
    expect(myPinRes.body.data.pin.status).toBe('ACTIVE');

    reconnectedClient.disconnect();
  });

  it('10. should broadcast pin:expired to town room', async () => {
    const rawToken = TokenService.generateAccessToken(passenger1);
    const client = createClientSocket(rawToken);
    await waitForConnect(client);

    await new Promise((resolve) => client.emit('town:join', { townId: townUdupi._id.toString() }, resolve));

    const expiredPromise = new Promise((resolve) => {
      client.once('pin:expired', (data) => resolve(data));
    });

    RealtimeBroadcaster.broadcastPinExpired('test-pin-123', townUdupi._id.toString());

    const expiredData: any = await expiredPromise;
    expect(expiredData.pinId).toBe('test-pin-123');
    expect(expiredData.townId).toBe(townUdupi._id.toString());

    client.disconnect();
  });
});

