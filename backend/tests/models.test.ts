import mongoose from 'mongoose';
import {
  User,
  Driver,
  Vehicle,
  Town,
  Route,
  WaitingPin,
  VehicleLocation,
  Report,
} from '../src/models';

describe('Milestone 2 - Database Models Unit & Integration Tests', () => {
  beforeEach(async () => {
    // Ensure collections and indexes are ready
    await User.syncIndexes();
    await Driver.syncIndexes();
    await Vehicle.syncIndexes();
    await Town.syncIndexes();
    await Route.syncIndexes();
    await WaitingPin.syncIndexes();
    await VehicleLocation.syncIndexes();
    await Report.syncIndexes();
  });

  afterEach(async () => {
    // Clear test collections between tests
    await Promise.all([
      User.deleteMany({}),
      Driver.deleteMany({}),
      Vehicle.deleteMany({}),
      Town.deleteMany({}),
      Route.deleteMany({}),
      WaitingPin.deleteMany({}),
      VehicleLocation.deleteMany({}),
      Report.deleteMany({}),
    ]);
  });

  describe('1. User Model', () => {
    it('should create a valid user with normalized phone number', async () => {
      const user = await User.create({
        name: 'Ramesh Kumar',
        phoneNumber: '9845012345',
        role: 'PASSENGER',
      });

      expect(user._id).toBeDefined();
      expect(user.phoneNumber).toBe('+919845012345'); // Normalized
      expect(user.role).toBe('PASSENGER');
      expect(user.isPhoneVerified).toBe(false);
      expect(user.isActive).toBe(true);
    });

    it('should fail validation when required fields are missing', async () => {
      await expect(User.create({})).rejects.toThrow();
    });

    it('should enforce unique phone numbers', async () => {
      await User.create({
        name: 'First User',
        phoneNumber: '+919845011111',
      });

      await expect(
        User.create({
          name: 'Second User',
          phoneNumber: '+919845011111',
        })
      ).rejects.toThrow(/duplicate key|E11000/);
    });
  });

  describe('2. Driver Model & Driver/User Relationship', () => {
    it('should create a driver profile referencing a valid User', async () => {
      const user = await User.create({
        name: 'Suresh Auto',
        phoneNumber: '+919845022222',
        role: 'DRIVER',
      });

      const driver = await Driver.create({
        userId: user._id,
      });

      expect(driver.userId.toString()).toBe(user._id.toString());
      expect(driver.verificationStatus).toBe('PENDING');
      expect(driver.dutyStatus).toBe('OFF_DUTY');
    });

    it('should prevent creating multiple driver profiles for the same user', async () => {
      const user = await User.create({
        name: 'Ganesh Driver',
        phoneNumber: '+919845033333',
        role: 'DRIVER',
      });

      await Driver.create({ userId: user._id });

      await expect(
        Driver.create({ userId: user._id })
      ).rejects.toThrow(/duplicate key|E11000/);
    });
  });

  describe('3. Vehicle Model', () => {
    it('should create a vehicle with uppercase normalized registration number', async () => {
      const user = await User.create({
        name: 'Driver A',
        phoneNumber: '+919845044444',
        role: 'DRIVER',
      });
      const driver = await Driver.create({ userId: user._id });

      const vehicle = await Vehicle.create({
        driverId: driver._id,
        vehicleType: 'AUTO_RICKSHAW',
        registrationNumber: 'ka 20 ab 1234',
        capacity: 3,
      });

      expect(vehicle.registrationNumber).toBe('KA20AB1234');
      expect(vehicle.vehicleType).toBe('AUTO_RICKSHAW');
      expect(vehicle.verificationStatus).toBe('PENDING');
    });

    it('should reject duplicate vehicle registration numbers', async () => {
      const user1 = await User.create({ name: 'Driver 1', phoneNumber: '+919845055551' });
      const driver1 = await Driver.create({ userId: user1._id });

      const user2 = await User.create({ name: 'Driver 2', phoneNumber: '+919845055552' });
      const driver2 = await Driver.create({ userId: user2._id });

      await Vehicle.create({
        driverId: driver1._id,
        registrationNumber: 'KA20XY9999',
      });

      await expect(
        Vehicle.create({
          driverId: driver2._id,
          registrationNumber: 'KA20XY9999',
        })
      ).rejects.toThrow(/duplicate key|E11000/);
    });
  });

  describe('4. Town Model & Coordinate Validation', () => {
    it('should create a town with center coordinates and optional boundary', async () => {
      const town = await Town.create({
        name: 'Udupi',
        state: 'Karnataka',
        center: {
          type: 'Point',
          coordinates: [74.7421, 13.3409],
        },
      });

      expect(town.name).toBe('Udupi');
      expect(town.center.coordinates).toEqual([74.7421, 13.3409]);
      expect(town.boundary).toBeUndefined(); // Optional boundary
    });

    it('should reject invalid coordinates (e.g., latitude > 90 or longitude > 180)', async () => {
      await expect(
        Town.create({
          name: 'Invalid Town',
          state: 'State',
          center: {
            type: 'Point',
            coordinates: [200, 100], // Invalid lng and lat
          },
        })
      ).rejects.toThrow();
    });
  });

  describe('5. Route Model', () => {
    it('should create a route with line string coordinates', async () => {
      const town = await Town.create({
        name: 'Udupi Town',
        state: 'Karnataka',
        center: { type: 'Point', coordinates: [74.7421, 13.3409] },
      });

      const route = await Route.create({
        townId: town._id,
        name: 'Bus Stand to Indrali',
        geometry: {
          type: 'LineString',
          coordinates: [
            [74.7421, 13.3409],
            [74.7600, 13.3480],
          ],
        },
        directions: ['OUTBOUND', 'INBOUND'],
      });

      expect(route.name).toBe('Bus Stand to Indrali');
      expect(route.geometry.coordinates.length).toBe(2);
    });

    it('should reject route with fewer than 2 coordinate points', async () => {
      const town = await Town.create({
        name: 'Udupi Town 2',
        state: 'Karnataka',
        center: { type: 'Point', coordinates: [74.7421, 13.3409] },
      });

      await expect(
        Route.create({
          townId: town._id,
          name: 'Invalid Route',
          geometry: {
            type: 'LineString',
            coordinates: [[74.7421, 13.3409]], // Only 1 point
          },
        })
      ).rejects.toThrow();
    });
  });

  describe('6. WaitingPin Model & Expiry Logic', () => {
    it('should create an active waiting pin and calculate expiration', async () => {
      const user = await User.create({ name: 'Passenger P', phoneNumber: '+919845066661' });
      const town = await Town.create({
        name: 'Town P',
        state: 'State',
        center: { type: 'Point', coordinates: [74.7421, 13.3409] },
      });

      const pin = await WaitingPin.create({
        passengerId: user._id,
        townId: town._id,
        location: { type: 'Point', coordinates: [74.7425, 13.3415] },
      });

      expect(pin.status).toBe('ACTIVE');
      expect(pin.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(pin.isExpired()).toBe(false);
    });

    it('should correctly evaluate expired state in application logic', async () => {
      const user = await User.create({ name: 'Passenger Exp', phoneNumber: '+919845066662' });
      const town = await Town.create({
        name: 'Town Exp',
        state: 'State',
        center: { type: 'Point', coordinates: [74.7421, 13.3409] },
      });

      // Pin expired 5 minutes ago
      const pastDate = new Date(Date.now() - 5 * 60 * 1000);
      const pin = await WaitingPin.create({
        passengerId: user._id,
        townId: town._id,
        location: { type: 'Point', coordinates: [74.7425, 13.3415] },
        expiresAt: pastDate,
      });

      expect(pin.isExpired()).toBe(true);
    });

    it('should enforce partial unique index: only 1 ACTIVE pin per passenger', async () => {
      const user = await User.create({ name: 'Passenger Unique', phoneNumber: '+919845066663' });
      const town = await Town.create({
        name: 'Town U',
        state: 'State',
        center: { type: 'Point', coordinates: [74.7421, 13.3409] },
      });

      await WaitingPin.create({
        passengerId: user._id,
        townId: town._id,
        location: { type: 'Point', coordinates: [74.7421, 13.3409] },
        status: 'ACTIVE',
      });

      // Second ACTIVE pin for same passenger should fail index constraint
      await expect(
        WaitingPin.create({
          passengerId: user._id,
          townId: town._id,
          location: { type: 'Point', coordinates: [74.7450, 13.3420] },
          status: 'ACTIVE',
        })
      ).rejects.toThrow(/duplicate key|E11000/);
    });
  });

  describe('7. VehicleLocation Model & Freshness Logic', () => {
    it('should maintain 1 location record per vehicle and check freshness', async () => {
      const user = await User.create({ name: 'Driver Loc', phoneNumber: '+919845077771' });
      const driver = await Driver.create({ userId: user._id });
      const vehicle = await Vehicle.create({
        driverId: driver._id,
        registrationNumber: 'KA20LOC1',
      });
      const town = await Town.create({
        name: 'Town Loc',
        state: 'State',
        center: { type: 'Point', coordinates: [74.7421, 13.3409] },
      });

      const loc = await VehicleLocation.create({
        vehicleId: vehicle._id,
        driverId: driver._id,
        townId: town._id,
        location: { type: 'Point', coordinates: [74.7421, 13.3409] },
        heading: 90,
        speed: 35,
        recordedAt: new Date(),
      });

      expect(loc.isFresh(2)).toBe(true);

      // Stale location from 10 minutes ago
      loc.recordedAt = new Date(Date.now() - 10 * 60 * 1000);
      expect(loc.isFresh(2)).toBe(false);
    });
  });

  describe('8. Report Model', () => {
    it('should create an administrative report', async () => {
      const reporter = await User.create({ name: 'Passenger Rep', phoneNumber: '+919845088881' });
      const driverUser = await User.create({ name: 'Driver Rep', phoneNumber: '+919845088882' });

      const report = await Report.create({
        reporterId: reporter._id,
        reportedUserId: driverUser._id,
        reason: 'OVERCHARGING',
        description: 'Driver demanded fare higher than normal meter/standard rate.',
      });

      expect(report.status).toBe('OPEN');
      expect(report.reason).toBe('OVERCHARGING');
      expect(report.reporterId.toString()).toBe(reporter._id.toString());
    });
  });
});

