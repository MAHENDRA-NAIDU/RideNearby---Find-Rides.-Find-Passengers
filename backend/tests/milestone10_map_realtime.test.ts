import http from 'http';
import { AddressInfo } from 'net';
import { io as ClientSocket, Socket as ClientSocketType } from 'socket.io-client';
import { Server as SocketIOServer } from 'socket.io';
import request from 'supertest';
import app from '../src/app';
import { initSocketServer, RealtimeBroadcaster } from '../src/realtime';
import { User } from '../src/models/User';
import { Driver } from '../src/models/Driver';
import { Vehicle } from '../src/models/Vehicle';
import { Town } from '../src/models/Town';
import { Route } from '../src/models/Route';
import { VehicleLocation } from '../src/models/VehicleLocation';
import { TokenService } from '../src/services/tokenService';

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

describe('Milestone 10 - Passenger Interactive Map & Real Vehicle Tracking Tests', () => {
  let townUdupi: any;
  let townMangalore: any;
  let route1: any;
  let passengerUser: any;
  let passengerToken: string;
  let driverUser: any;
  let driverProfile: any;
  let driverToken: string;
  let vehicleDoc: any;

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
      Driver.deleteMany({}),
      Vehicle.deleteMany({}),
      Town.deleteMany({}),
      Route.deleteMany({}),
      VehicleLocation.deleteMany({}),
    ]);

    // Seed Towns
    townUdupi = await Town.create({
      name: 'Udupi',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: [74.7421, 13.3409] },
      isActive: true,
    });

    townMangalore = await Town.create({
      name: 'Mangalore',
      state: 'Karnataka',
      country: 'India',
      center: { type: 'Point', coordinates: [74.856, 12.9141] },
      isActive: true,
    });

    // Seed Route in Udupi
    route1 = await Route.create({
      townId: townUdupi._id,
      name: 'City Bus Stand to Manipal Tiger Circle',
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

    // Seed Passenger
    passengerUser = await User.create({
      name: 'Ananya Rao',
      phoneNumber: '+919845011111',
      role: 'PASSENGER',
      isPhoneVerified: true,
      isActive: true,
    });
    passengerToken = TokenService.generateAccessToken(passengerUser);

    // Seed Driver
    driverUser = await User.create({
      name: 'Santosh Devadiga',
      phoneNumber: '+919845022222',
      role: 'DRIVER',
      isPhoneVerified: true,
      isActive: true,
    });
    driverToken = TokenService.generateAccessToken(driverUser);

    driverProfile = await Driver.create({
      userId: driverUser._id,
      townId: townUdupi._id,
      verificationStatus: 'VERIFIED',
      dutyStatus: 'OFF_DUTY',
      selectedRouteId: route1._id,
      selectedDirection: 'OUTBOUND',
    });

    // Seed Vehicle
    vehicleDoc = await Vehicle.create({
      driverId: driverProfile._id,
      townId: townUdupi._id,
      registrationNumber: 'KA-20-EQ-5544',
      vehicleType: 'AUTO_RICKSHAW',
      capacity: 3,
      verificationStatus: 'VERIFIED',
      isActive: true,
    });

    // Start duty session
    await request(app)
      .post('/api/v1/drivers/duty/start')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ vehicleId: vehicleDoc._id.toString() });
  });

  describe('1. Real Town & Route Discovery APIs', () => {
    it('GET /api/v1/towns should list all active towns without fake data', async () => {
      const res = await request(app).get('/api/v1/towns');
      expect(res.status).toBe(200);
      expect(res.body.code).toBe(200);
      expect(res.body.data.towns.length).toBe(2);
      expect(res.body.data.towns[0].name).toBeDefined();
    });

    it('GET /api/v1/towns/:townId/routes should return approved route geometries', async () => {
      const res = await request(app).get(`/api/v1/towns/${townUdupi._id}/routes`);
      expect(res.status).toBe(200);
      expect(res.body.code).toBe(200);
      expect(res.body.data.routes.length).toBe(1);
      expect(res.body.data.routes[0].name).toBe('City Bus Stand to Manipal Tiger Circle');
      expect(res.body.data.routes[0].geometry.type).toBe('LineString');
    });
  });

  describe('2. Real Vehicle Discovery & Freshness Filtering', () => {
    it('GET /api/v1/locations/town/:townId should return empty when no vehicles have reported GPS', async () => {
      const res = await request(app).get(`/api/v1/locations/town/${townUdupi._id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.vehicles).toEqual([]);
      expect(res.body.data.total).toBe(0);
    });

    it('GET /api/v1/locations/town/:townId should return active vehicle with sanitized public DTO', async () => {
      // Driver submits GPS location
      await request(app)
        .post('/api/v1/locations/update')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({
          vehicleId: vehicleDoc._id.toString(),
          coordinates: [74.7455, 13.3425],
          heading: 90,
          speed: 25,
        });

      const res = await request(app).get(`/api/v1/locations/town/${townUdupi._id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.vehicles.length).toBe(1);

      const v = res.body.data.vehicles[0];
      expect(v.vehicleId).toBe(vehicleDoc._id.toString());
      expect(v.registrationNumber).toBe('KA20EQ5544');
      expect(v.vehicleType).toBe('AUTO_RICKSHAW');
      expect(v.location.coordinates).toEqual([74.7455, 13.3425]);
      expect(v.heading).toBe(90);
      expect(v.speed).toBe(25);
      expect(v.routeName).toBe('City Bus Stand to Manipal Tiger Circle');

      // Confidentiality check: Driver phone number must NEVER be exposed
      expect((v as any).phoneNumber).toBeUndefined();
      expect((v as any).driverPhone).toBeUndefined();
    });

    it('should strictly isolate vehicles by town (Town A vehicle not visible in Town B)', async () => {
      // Driver submits GPS in Udupi
      await request(app)
        .post('/api/v1/locations/update')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({
          vehicleId: vehicleDoc._id.toString(),
          coordinates: [74.7455, 13.3425],
          heading: 90,
          speed: 20,
        });

      // Query Mangalore
      const res = await request(app).get(`/api/v1/locations/town/${townMangalore._id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.vehicles).toEqual([]);
      expect(res.body.data.total).toBe(0);
    });

    it('should exclude vehicles with stale GPS updates older than freshness threshold', async () => {
      // Insert stale location (10 minutes old) directly in DB
      const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
      await VehicleLocation.create({
        vehicleId: vehicleDoc._id,
        driverId: driverProfile._id,
        townId: townUdupi._id,
        location: { type: 'Point', coordinates: [74.7455, 13.3425] },
        heading: 90,
        speed: 20,
        isOnline: true,
        recordedAt: tenMinsAgo,
      });

      const res = await request(app).get(`/api/v1/locations/town/${townUdupi._id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.vehicles).toEqual([]);
      expect(res.body.data.total).toBe(0);
    });
  });

  describe('3. Socket.IO Live Vehicle Tracking & Events', () => {
    it('passenger client should connect, join town room, and receive location:updated in real time', async () => {
      const passengerSocket = createClientSocket(passengerToken);
      await waitForConnect(passengerSocket);

      // Subscribe to town room
      const joinAck = await new Promise<any>((resolve) => {
        passengerSocket.emit('town:join', { townId: townUdupi._id.toString() }, resolve);
      });
      expect(joinAck.success).toBe(true);

      // Prepare promise to receive live location update
      const locationPromise = new Promise<any>((resolve) => {
        passengerSocket.once('location:updated', (payload) => {
          resolve(payload);
        });
      });

      // Driver submits GPS ping
      const updateRes = await request(app)
        .post('/api/v1/locations/update')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({
          vehicleId: vehicleDoc._id.toString(),
          coordinates: [74.7501, 13.345],
          heading: 120,
          speed: 28,
        });
      expect(updateRes.status).toBe(200);

      // Await socket broadcast
      const liveEvent = await locationPromise;
      expect(liveEvent.vehicleId).toBe(vehicleDoc._id.toString());
      expect(liveEvent.registrationNumber).toBe('KA20EQ5544');
      expect(liveEvent.location.coordinates).toEqual([74.7501, 13.345]);
      expect(liveEvent.heading).toBe(120);
      expect(liveEvent.speed).toBe(28);

      passengerSocket.disconnect();
    });

    it('passenger client should receive vehicle:offline when driver goes off duty', async () => {
      // First update location
      await request(app)
        .post('/api/v1/locations/update')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({
          vehicleId: vehicleDoc._id.toString(),
          coordinates: [74.7501, 13.345],
          heading: 120,
          speed: 20,
        });

      const passengerSocket = createClientSocket(passengerToken);
      await waitForConnect(passengerSocket);

      await new Promise<any>((resolve) => {
        passengerSocket.emit('town:join', { townId: townUdupi._id.toString() }, resolve);
      });

      const offlinePromise = new Promise<any>((resolve) => {
        passengerSocket.once('vehicle:offline', (data) => {
          resolve(data);
        });
      });

      // Driver ends duty
      const endDutyRes = await request(app)
        .post('/api/v1/drivers/duty/end')
        .set('Authorization', `Bearer ${driverToken}`);
      expect(endDutyRes.status).toBe(200);

      const offlineEvent = await offlinePromise;
      expect(offlineEvent.vehicleId).toBe(vehicleDoc._id.toString());
      expect(offlineEvent.townId).toBe(townUdupi._id.toString());

      passengerSocket.disconnect();
    });

    it('should allow clean reconnection and recover current vehicle state via REST', async () => {
      // Submit fresh location
      await request(app)
        .post('/api/v1/locations/update')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({
          vehicleId: vehicleDoc._id.toString(),
          coordinates: [74.76, 13.35],
          heading: 180,
          speed: 22,
        });

      // Client connects, joins room, disconnects, and reconnects
      const passengerSocket = createClientSocket(passengerToken);
      await waitForConnect(passengerSocket);

      await new Promise<any>((resolve) => {
        passengerSocket.emit('town:join', { townId: townUdupi._id.toString() }, resolve);
      });

      passengerSocket.disconnect();

      // Client recovers state by calling GET /api/v1/locations/town/:townId
      const recoveryRes = await request(app).get(`/api/v1/locations/town/${townUdupi._id}`);
      expect(recoveryRes.status).toBe(200);
      expect(recoveryRes.body.data.vehicles.length).toBe(1);
      expect(recoveryRes.body.data.vehicles[0].location.coordinates).toEqual([74.76, 13.35]);
    });
  });
});
