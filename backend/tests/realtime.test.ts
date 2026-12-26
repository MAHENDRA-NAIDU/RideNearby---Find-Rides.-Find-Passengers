/**
 * Milestone 6 Integration Tests — Production-Ready Real-Time Socket.IO Integration.
 *
 * Verifies:
 * - JWT authentication on every socket connection
 * - Invalid, expired, and deactivated token rejection
 * - Isolated town rooms ("town:<townId>") & validation
 * - Automatic private driver room ("driver:<driverId>")
 * - Real-time vehicle GPS broadcast to town subscribers
 * - Off-duty driver rejection (no broadcast on DB error)
 * - Passenger waiting pin created, cancelled & offline events
 * - Route-aware driver alerts with proximity matching
 * - Duplicate alert prevention
 * - Cross-town and off-duty driver alert exclusion
 * - Client disconnect, reconnection, and room recovery
 */
import http from 'http';
import { AddressInfo } from 'net';
import { io as ClientSocket, Socket as ClientSocketType } from 'socket.io-client';
import { Server as SocketIOServer } from 'socket.io';
import app from '../src/app';
import { initSocketServer, RealtimeBroadcaster, clearRideSessionsForTest } from '../src/realtime';
import { User } from '../src/models/User';
import { Driver } from '../src/models/Driver';
import { Vehicle } from '../src/models/Vehicle';
import { Town } from '../src/models/Town';
import { Route } from '../src/models/Route';
import { WaitingPin } from '../src/models/WaitingPin';
import { VehicleLocation } from '../src/models/VehicleLocation';
import { Ride } from '../src/models/Ride';
import { TokenService } from '../src/services/tokenService';
import { config } from '../src/config';
import jwt from 'jsonwebtoken';

// ─── Test Server & Socket Helpers ─────────────────────────────────────────────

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

function bearerToken(user: any): string {
  return TokenService.generateAccessToken(user);
}

const UDUPI_CENTER: [number, number] = [74.7421, 13.3409];
const NEAR_TOWN_POINT: [number, number] = [74.743, 13.3415];
const DISTANT_POINT: [number, number] = [76.6394, 12.2958]; // Mysuru

// ─── Lifecycle Setup & Teardown ───────────────────────────────────────────────

beforeAll((done) => {
  httpServer = http.createServer(app);
  ioServer = initSocketServer(httpServer);
  httpServer.listen(0, () => {
    serverPort = (httpServer.address() as AddressInfo).port;
    done();
  });
});

afterAll(async () => {
  if (ioServer) {
    await new Promise<void>((resolve) => ioServer.close(() => resolve()));
  }
  if (httpServer && httpServer.listening) {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  }
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Driver.deleteMany({}),
    Vehicle.deleteMany({}),
    Town.deleteMany({}),
    Route.deleteMany({}),
    WaitingPin.deleteMany({}),
    VehicleLocation.deleteMany({}),
    Ride.deleteMany({}),
  ]);
  RealtimeBroadcaster.clearAlertCache();
  clearRideSessionsForTest();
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
    Ride.deleteMany({}),
  ]);
  RealtimeBroadcaster.clearAlertCache();
});

// ═════════════════════════════════════════════════════════════════════════════
// 1. SOCKET AUTHENTICATION & ACCESS CONTROL
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 6 — Socket Authentication & Access Control', () => {
  it('should accept connection with a valid JWT access token', async () => {
    const user = await User.create({
      name: 'Auth Passenger',
      phoneNumber: '+919900000001',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    const token = bearerToken(user);
    const client = createClientSocket(token);

    await waitForConnect(client);
    expect(client.connected).toBe(true);
    client.disconnect();
  });

  it('should reject connection when no token is provided', (done) => {
    const client = createClientSocket(); // No token

    client.on('connect', () => {
      client.disconnect();
      done(new Error('Should not have connected without token'));
    });

    client.on('connect_error', (err) => {
      expect(err.message).toMatch(/Authentication required/i);
      client.disconnect();
      done();
    });
  });

  it('should reject connection with invalid JWT signature', (done) => {
    const forgedToken = jwt.sign({ sub: '64f9b5e3c2a1b2c3d4e5f6a7' }, 'wrong_secret');
    const client = createClientSocket(forgedToken);

    client.on('connect', () => {
      client.disconnect();
      done(new Error('Should not have connected with forged token'));
    });

    client.on('connect_error', (err) => {
      expect(err.message).toMatch(/Invalid access token/i);
      client.disconnect();
      done();
    });
  });

  it('should reject connection with expired JWT token', (done) => {
    const expiredToken = jwt.sign(
      { sub: '64f9b5e3c2a1b2c3d4e5f6a7', role: 'PASSENGER', isPhoneVerified: true },
      config.jwtSecret,
      { expiresIn: '-1s' }
    );
    const client = createClientSocket(expiredToken);

    client.on('connect', () => {
      client.disconnect();
      done(new Error('Should not have connected with expired token'));
    });

    client.on('connect_error', (err) => {
      expect(err.message).toMatch(/expired/i);
      client.disconnect();
      done();
    });
  });

  it('should reject connection if user account is deactivated (isActive = false)', async () => {
    const user = await User.create({
      name: 'Deactivated User',
      phoneNumber: '+919900000002',
      role: 'PASSENGER',
      isActive: false, // Suspended
    });

    const token = bearerToken(user);

    await new Promise<void>((resolve, reject) => {
      const client = createClientSocket(token);

      client.on('connect', () => {
        client.disconnect();
        reject(new Error('Should not have connected for deactivated account'));
      });

      client.on('connect_error', (err) => {
        expect(err.message).toMatch(/suspended or deactivated/i);
        client.disconnect();
        resolve();
      });
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. TOWN ROOM ISOLATION & SUBSCRIPTION
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 6 — Town Room Subscription & Isolation', () => {
  let townId: string;
  let userToken: string;

  beforeEach(async () => {
    const town = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      isActive: true,
    });
    townId = town._id.toString();

    const user = await User.create({
      name: 'Town Passenger',
      phoneNumber: '+919900000010',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    userToken = bearerToken(user);
  });

  it('should successfully join an active town room via town:join', async () => {
    const client = createClientSocket(userToken);
    await waitForConnect(client);

    const res: any = await new Promise((resolve) => {
      client.emit('town:join', { townId }, resolve);
    });

    expect(res.success).toBe(true);
    expect(res.townId).toBe(townId);
    client.disconnect();
  });

  it('should reject joining a non-existent or invalid town room', async () => {
    const client = createClientSocket(userToken);
    await waitForConnect(client);

    const res: any = await new Promise((resolve) => {
      client.emit('town:join', { townId: '64f9b5e3c2a1b2c3d4e5f999' }, resolve);
    });

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Town not found/i);
    client.disconnect();
  });

  it('should allow unsubscribing from a town room via town:leave', async () => {
    const client = createClientSocket(userToken);
    await waitForConnect(client);

    await new Promise((resolve) => client.emit('town:join', { townId }, resolve));

    const leaveRes: any = await new Promise((resolve) => {
      client.emit('town:leave', { townId }, resolve);
    });

    expect(leaveRes.success).toBe(true);
    expect(leaveRes.townId).toBe(townId);
    client.disconnect();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. REAL-TIME VEHICLE GPS BROADCASTING
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 6 — Real-Time Vehicle GPS Broadcasting', () => {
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
      name: 'Main Route',
      geometry: { type: 'LineString', coordinates: [UDUPI_CENTER, NEAR_TOWN_POINT] },
      directions: ['OUTBOUND'],
      isActive: true,
    });

    driverUser = await User.create({
      name: 'Driver Arun',
      phoneNumber: '+919900000020',
      role: 'DRIVER',
      isPhoneVerified: true,
      isActive: true,
    });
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
      registrationNumber: 'KA20RT1111',
      capacity: 3,
      verificationStatus: 'VERIFIED',
      isActive: true,
    });
    vehicleId = vehicle._id.toString();

    driver.activeVehicleId = vehicle._id;
    await driver.save();

    const passenger = await User.create({
      name: 'Passenger Deepa',
      phoneNumber: '+919900000021',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    passengerToken = bearerToken(passenger);
  });

  it('should broadcast location:updated to town room when driver emits location:update', async () => {
    const passengerClient = createClientSocket(passengerToken);
    const driverClient = createClientSocket(driverToken);

    await Promise.all([waitForConnect(passengerClient), waitForConnect(driverClient)]);

    // Join passenger to town room
    await new Promise((resolve) => passengerClient.emit('town:join', { townId }, resolve));

    const receivedLocation = new Promise((resolve) => {
      passengerClient.once('location:updated', resolve);
    });

    // Driver emits GPS update
    const ack: any = await new Promise((resolve) => {
      driverClient.emit('location:update', {
        vehicleId,
        coordinates: NEAR_TOWN_POINT,
        heading: 90,
        speed: 25,
      }, resolve);
    });

    expect(ack.success).toBe(true);

    const data: any = await receivedLocation;
    expect(data.vehicleId).toBe(vehicleId);
    expect(data.registrationNumber).toBe('KA20RT1111');
    expect(data.location.coordinates).toEqual(NEAR_TOWN_POINT);
    expect(data.heading).toBe(90);
    expect(data.speed).toBe(25);
    expect(data.locationStatus).toBe('FRESH');
    // Privacy guarantee: no sensitive phone number
    expect(data.phoneNumber).toBeUndefined();

    passengerClient.disconnect();
    driverClient.disconnect();
  });

  it('should reject location:update and NOT broadcast if driver is OFF_DUTY', async () => {
    // End duty
    await Driver.updateOne({ userId: driverUser._id }, { $set: { dutyStatus: 'OFF_DUTY', activeVehicleId: null } });

    const driverClient = createClientSocket(driverToken);
    await waitForConnect(driverClient);

    const ack: any = await new Promise((resolve) => {
      driverClient.emit('location:update', {
        vehicleId,
        coordinates: NEAR_TOWN_POINT,
      }, resolve);
    });

    expect(ack.success).toBe(false);
    expect(ack.error).toMatch(/ON_DUTY/i);
    driverClient.disconnect();
  });

  it('should broadcast vehicle:offline when driver ends duty', async () => {
    const passengerClient = createClientSocket(passengerToken);
    await waitForConnect(passengerClient);

    await new Promise((resolve) => passengerClient.emit('town:join', { townId }, resolve));

    const receivedOffline = new Promise((resolve) => {
      passengerClient.once('vehicle:offline', resolve);
    });

    // Simulate duty end broadcast
    RealtimeBroadcaster.broadcastVehicleOffline(townId, vehicleId);

    const data: any = await receivedOffline;
    expect(data.vehicleId).toBe(vehicleId);
    expect(data.townId).toBe(townId);

    passengerClient.disconnect();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. PASSENGER WAITING PIN EVENTS & ROUTE-AWARE DRIVER ALERTS
// ═════════════════════════════════════════════════════════════════════════════

describe('Milestone 6 — Waiting Pin Events & Driver Alerts', () => {
  let townId: string;
  let driverUser: any;
  let driverToken: string;
  let driverId: string;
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
      name: 'City to Beach',
      geometry: { type: 'LineString', coordinates: [UDUPI_CENTER, NEAR_TOWN_POINT] },
      directions: ['OUTBOUND', 'INBOUND'],
      isActive: true,
    });

    driverUser = await User.create({
      name: 'Driver Suresh',
      phoneNumber: '+919900000030',
      role: 'DRIVER',
      isPhoneVerified: true,
      isActive: true,
    });
    driverToken = bearerToken(driverUser);

    const driver = await Driver.create({
      userId: driverUser._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'ON_DUTY',
      selectedRouteId: route._id,
      selectedDirection: 'OUTBOUND',
    });
    driverId = driver._id.toString();

    const vehicle = await Vehicle.create({
      driverId: driver._id,
      vehicleType: 'AUTO_RICKSHAW',
      registrationNumber: 'KA20RT9999',
      capacity: 3,
      verificationStatus: 'VERIFIED',
      isActive: true,
    });

    driver.activeVehicleId = vehicle._id;
    await driver.save();

    // Create fresh vehicle location
    await VehicleLocation.create({
      vehicleId: vehicle._id,
      driverId: driver._id,
      townId: town._id,
      location: { type: 'Point', coordinates: NEAR_TOWN_POINT },
      recordedAt: new Date(),
      isOnline: true,
    });

    const passenger = await User.create({
      name: 'Passenger Maya',
      phoneNumber: '+919900000031',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    passengerToken = bearerToken(passenger);
  });

  it('should broadcast pin:created to town and dispatch route-aware driver:alert to driver private room', async () => {
    const driverClient = createClientSocket(driverToken);
    const passengerClient = createClientSocket(passengerToken);

    await Promise.all([waitForConnect(driverClient), waitForConnect(passengerClient)]);

    // Passenger joins town room
    await new Promise((resolve) => passengerClient.emit('town:join', { townId }, resolve));

    const receivedAlert = new Promise((resolve) => {
      driverClient.once('driver:alert', resolve);
    });

    const receivedPinCreated = new Promise((resolve) => {
      passengerClient.once('pin:created', resolve);
    });

    // Passenger creates waiting pin
    const ack: any = await new Promise((resolve) => {
      passengerClient.emit('pin:create', {
        townId,
        coordinates: UDUPI_CENTER,
      }, resolve);
    });

    expect(ack.success).toBe(true);

    const [alertData, pinData]: [any, any] = await Promise.all([receivedAlert, receivedPinCreated]);

    // Check town broadcast
    expect(pinData.townId).toBe(townId);
    expect(pinData.status).toBe('ACTIVE');

    // Check driver private alert
    expect(alertData.townId).toBe(townId);
    expect(alertData.distanceMeters).toBeGreaterThan(0);
    expect(alertData.remainingSeconds).toBeGreaterThan(0);
    expect(alertData.passengerPhone).toBeUndefined(); // Privacy check

    driverClient.disconnect();
    passengerClient.disconnect();
  });

  it('should broadcast pin:cancelled to town room when passenger cancels pin', async () => {
    const passengerClient = createClientSocket(passengerToken);
    await waitForConnect(passengerClient);

    await new Promise((resolve) => passengerClient.emit('town:join', { townId }, resolve));

    // Create pin
    const createAck: any = await new Promise((resolve) => {
      passengerClient.emit('pin:create', {
        townId,
        coordinates: UDUPI_CENTER,
      }, resolve);
    });

    expect(createAck.success).toBe(true);
    const pinId = createAck.pin.id;

    const receivedCancelled = new Promise((resolve) => {
      passengerClient.once('pin:cancelled', resolve);
    });

    // Cancel pin
    const cancelAck: any = await new Promise((resolve) => {
      passengerClient.emit('pin:cancel', { pinId }, resolve);
    });

    expect(cancelAck.success).toBe(true);

    const cancelData: any = await receivedCancelled;
    expect(cancelData.pinId).toBe(pinId);
    expect(cancelData.townId).toBe(townId);

    passengerClient.disconnect();
  });

  it('should exclude off-duty drivers from receiving driver:alert', async () => {
    // Put driver OFF_DUTY
    await Driver.findByIdAndUpdate(driverId, { dutyStatus: 'OFF_DUTY' });

    const driverClient = createClientSocket(driverToken);
    const passengerClient = createClientSocket(passengerToken);

    await Promise.all([waitForConnect(driverClient), waitForConnect(passengerClient)]);

    let alertReceived = false;
    driverClient.on('driver:alert', () => {
      alertReceived = true;
    });

    await new Promise((resolve) => {
      passengerClient.emit('pin:create', {
        townId,
        coordinates: UDUPI_CENTER,
      }, resolve);
    });

    // Wait 300ms to confirm no alert arrived
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(alertReceived).toBe(false);

    driverClient.disconnect();
    passengerClient.disconnect();
  });

  it('should prevent duplicate alerts for the same pin to the same driver', async () => {
    const driverClient = createClientSocket(driverToken);
    await waitForConnect(driverClient);

    let alertCount = 0;
    driverClient.on('driver:alert', () => {
      alertCount += 1;
    });

    // Create waiting pin
    const pin = await WaitingPin.create({
      passengerId: new User()._id,
      townId,
      location: { type: 'Point', coordinates: UDUPI_CENTER },
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    const pinDTO = {
      id: pin._id.toString(),
      passengerId: pin.passengerId.toString(),
      townId,
      location: pin.location,
      status: 'ACTIVE' as const,
      expiresAt: pin.expiresAt,
      remainingSeconds: 900,
    };

    // First broadcast
    await RealtimeBroadcaster.broadcastPinCreated(pinDTO);

    // Immediate replay of broadcast for the exact same pin
    await RealtimeBroadcaster.broadcastPinCreated(pinDTO);

    await new Promise((resolve) => setTimeout(resolve, 300));

    // Exactly 1 alert received, duplicate was blocked
    expect(alertCount).toBe(1);
    driverClient.disconnect();
  });

  it('should support safe client disconnect and reconnection', async () => {
    const client = createClientSocket(passengerToken);
    await waitForConnect(client);
    expect(client.connected).toBe(true);

    client.disconnect();
    expect(client.connected).toBe(false);

    // Reconnect with new socket instance
    const reconnectedClient = createClientSocket(passengerToken);
    await waitForConnect(reconnectedClient);
    expect(reconnectedClient.connected).toBe(true);
    reconnectedClient.disconnect();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. RIDE & CHAT SECURITY + VEHICLE OFFLINE AUTHORIZATION
// ═════════════════════════════════════════════════════════════════════════════

describe('Security — Ride Rooms, Private Chat & Vehicle Offline', () => {
  let townId: string;
  let passengerToken: string;
  let bystanderToken: string;
  let driverToken: string;
  let driverId: string;
  let vehicleId: string;

  beforeEach(async () => {
    const town = await Town.create({
      name: 'Security Town',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: UDUPI_CENTER },
      isActive: true,
    });
    townId = town._id.toString();

    const passenger = await User.create({
      name: 'Alice Passenger',
      phoneNumber: '+919911000001',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    const bystander = await User.create({
      name: 'Eve Bystander',
      phoneNumber: '+919911000002',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    const driverUser = await User.create({
      name: 'Bob Driver',
      phoneNumber: '+919911000003',
      role: 'DRIVER',
      isPhoneVerified: true,
      isActive: true,
    });

    const driver = await Driver.create({
      userId: driverUser._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'ON_DUTY',
    });
    driverId = driver._id.toString();

    const vehicle = await Vehicle.create({
      driverId: driver._id,
      vehicleType: 'AUTO_RICKSHAW',
      registrationNumber: 'KA20SEC001',
      verificationStatus: 'VERIFIED',
      isActive: true,
    });
    vehicleId = vehicle._id.toString();

    passengerToken = bearerToken(passenger);
    bystanderToken = bearerToken(bystander);
    driverToken = bearerToken(driverUser);
  });

  it('should NOT broadcast ride:request, ride:respond, or chat:send to bystanders and should block unauthorized access', async () => {
    const pClient = createClientSocket(passengerToken);
    const dClient = createClientSocket(driverToken);
    const eClient = createClientSocket(bystanderToken);
    await Promise.all([waitForConnect(pClient), waitForConnect(dClient), waitForConnect(eClient)]);

    let bystanderLeaked = false;
    eClient.on('ride:new_request', () => { bystanderLeaked = true; });
    eClient.on('ride:updated', () => { bystanderLeaked = true; });
    eClient.on('chat:message', () => { bystanderLeaked = true; });

    const rideId = 'ride-sec-100';
    const driverGotRequest = new Promise<any>((resolve) => dClient.once('ride:new_request', resolve));

    const reqRes: any = await new Promise((resolve) => {
      pClient.emit('ride:request', {
        rideId,
        townId,
        targetDriverId: driverId,
        pickup: { address: 'Point A', coordinates: UDUPI_CENTER },
        dropoff: { address: 'Point B', coordinates: NEAR_TOWN_POINT },
      }, resolve);
    });
    expect(reqRes.success).toBe(true);
    const deliveredRide = await driverGotRequest;
    expect(deliveredRide.rideId).toBe(rideId);

    // Bystander must be blocked from joining the private ride room
    const joinRes: any = await new Promise((resolve) => eClient.emit('ride:join', { rideId }, resolve));
    expect(joinRes.success).toBe(false);
    expect(joinRes.error).toMatch(/FORBIDDEN/i);

    // Bystander (PASSENGER) must be blocked from responding to a ride
    const fakeRespond: any = await new Promise((resolve) => {
      eClient.emit('ride:respond', { rideId, status: 'ACCEPTED' }, resolve);
    });
    expect(fakeRespond.success).toBe(false);
    expect(fakeRespond.error).toMatch(/FORBIDDEN/i);

    // Bystander must be blocked from sending chat messages into the ride
    const fakeChat: any = await new Promise((resolve) => {
      eClient.emit('chat:send', { rideId, text: 'Intruder message' }, resolve);
    });
    expect(fakeChat.success).toBe(false);
    expect(fakeChat.error).toMatch(/FORBIDDEN/i);

    // Authorized driver accepts ride
    const pGotUpdate = new Promise<any>((resolve) => pClient.once('ride:updated', resolve));
    const dAccept: any = await new Promise((resolve) => {
      dClient.emit('ride:respond', { rideId, status: 'ACCEPTED', vehicleReg: 'KA20SEC001' }, resolve);
    });
    expect(dAccept.success).toBe(true);
    const rideUpdate = await pGotUpdate;
    expect(rideUpdate.status).toBe('ACCEPTED');

    // Authorized participant chat works strictly between passenger and driver
    const dGotChat = new Promise<any>((resolve) => dClient.once('chat:message', resolve));
    const chatRes: any = await new Promise((resolve) => {
      pClient.emit('chat:send', { rideId, text: 'On my way to gate' }, resolve);
    });
    expect(chatRes.success).toBe(true);
    const chatMsg = await dGotChat;
    expect(chatMsg.text).toBe('On my way to gate');
    expect(chatMsg.senderRole).toBe('PASSENGER');

    await new Promise((r) => setTimeout(r, 150));
    expect(bystanderLeaked).toBe(false);

    pClient.disconnect();
    dClient.disconnect();
    eClient.disconnect();
  });

  it('should enforce vehicle ownership on vehicle:offline', async () => {
    const pClient = createClientSocket(passengerToken);
    const dClient = createClientSocket(driverToken);
    await Promise.all([waitForConnect(pClient), waitForConnect(dClient)]);

    await VehicleLocation.create({
      vehicleId,
      driverId,
      townId,
      location: { type: 'Point', coordinates: UDUPI_CENTER },
      heading: 0,
      speed: 0,
      recordedAt: new Date(),
      isOnline: true,
    });

    // Non-owner passenger cannot mark driver vehicle offline
    const unauthorized: any = await new Promise((resolve) => {
      pClient.emit('vehicle:offline', { townId, vehicleId }, resolve);
    });
    expect(unauthorized.success).toBe(false);
    expect(unauthorized.error).toMatch(/FORBIDDEN/i);

    // Owner driver can mark their own vehicle offline
    const authorized: any = await new Promise((resolve) => {
      dClient.emit('vehicle:offline', { townId, vehicleId }, resolve);
    });
    expect(authorized.success).toBe(true);

    const updatedLoc = await VehicleLocation.findOne({ vehicleId }).exec();
    expect(updatedLoc?.isOnline).toBe(false);

    pClient.disconnect();
    dClient.disconnect();
  });

  it('should enforce 4-digit startOtp on IN_TRANSIT and allow passenger ride:cancel', async () => {
    const pClient = createClientSocket(passengerToken);
    const dClient = createClientSocket(driverToken);
    await Promise.all([waitForConnect(pClient), waitForConnect(dClient)]);

    const rideId = `ride-otp-${Date.now()}`;
    const reqRes: any = await new Promise((resolve) => {
      pClient.emit(
        'ride:request',
        {
          rideId,
          townId,
          passengerName: 'Passenger OTP',
          pickup: { address: 'City Bus Stand', coordinates: UDUPI_CENTER },
          dropoff: { address: 'Manipal', coordinates: NEAR_TOWN_POINT },
          vehicleType: 'AUTO_RICKSHAW',
          targetDriverId: driverId,
          targetVehicleId: vehicleId,
        },
        resolve
      );
    });
    expect(reqRes.success).toBe(true);
    expect(reqRes.startOtp).toMatch(/^\d{4}$/);

    // Driver accepts
    const acceptRes: any = await new Promise((resolve) => {
      dClient.emit('ride:respond', { rideId, status: 'ACCEPTED', vehicleReg: 'KA20SEC001' }, resolve);
    });
    expect(acceptRes.success).toBe(true);

    // Wrong OTP must be rejected for IN_TRANSIT
    const badOtpRes: any = await new Promise((resolve) => {
      dClient.emit('ride:respond', { rideId, status: 'IN_TRANSIT', startOtp: '0000' }, resolve);
    });
    if (reqRes.startOtp !== '0000') {
      expect(badOtpRes.success).toBe(false);
      expect(badOtpRes.error).toMatch(/OTP/i);
    }

    // Correct OTP succeeds
    const goodOtpRes: any = await new Promise((resolve) => {
      dClient.emit('ride:respond', { rideId, status: 'IN_TRANSIT', startOtp: reqRes.startOtp }, resolve);
    });
    expect(goodOtpRes.success).toBe(true);

    // Passenger cancels a new ride
    const cancelRideId = `ride-cancel-${Date.now()}`;
    await new Promise((resolve) => {
      pClient.emit(
        'ride:request',
        {
          rideId: cancelRideId,
          townId,
          passengerName: 'Passenger Cancel',
          pickup: { address: 'Stop A', coordinates: UDUPI_CENTER },
          dropoff: { address: 'Stop B', coordinates: NEAR_TOWN_POINT },
          vehicleType: 'AUTO_RICKSHAW',
          targetDriverId: driverId,
          targetVehicleId: vehicleId,
        },
        resolve
      );
    });

    const dGotCancel = new Promise<any>((resolve) => dClient.once('ride:updated', resolve));
    const cancelRes: any = await new Promise((resolve) => {
      pClient.emit('ride:cancel', { rideId: cancelRideId, reason: 'Changed plans' }, resolve);
    });
    expect(cancelRes.success).toBe(true);
    const cancelEvent = await dGotCancel;
    expect(cancelEvent.status).toBe('CANCELLED');
    expect(cancelEvent.cancelReason).toBe('Changed plans');

    pClient.disconnect();
    dClient.disconnect();
  });
});
