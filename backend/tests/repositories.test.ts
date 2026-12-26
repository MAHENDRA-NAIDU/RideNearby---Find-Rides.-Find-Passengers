import {
  UserRepository,
  DriverRepository,
  VehicleRepository,
  TownRepository,
  RouteRepository,
  WaitingPinRepository,
  VehicleLocationRepository,
  ReportRepository,
} from '../src/repositories';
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

describe('Milestone 2 - Data Access Layer (Repositories) Integration Tests', () => {
  beforeEach(async () => {
    await Promise.all([
      User.syncIndexes(),
      Driver.syncIndexes(),
      Vehicle.syncIndexes(),
      Town.syncIndexes(),
      Route.syncIndexes(),
      WaitingPin.syncIndexes(),
      VehicleLocation.syncIndexes(),
      Report.syncIndexes(),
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
      Report.deleteMany({}),
    ]);
  });

  describe('UserRepository', () => {
    it('should create and retrieve user by ID and normalized phone number', async () => {
      const user = await UserRepository.create({
        name: 'Rohan Naik',
        phoneNumber: '9845099991',
        role: 'PASSENGER',
      });

      const foundById = await UserRepository.findById(user.id);
      expect(foundById).not.toBeNull();
      expect(foundById?.name).toBe('Rohan Naik');

      const foundByPhone = await UserRepository.findByPhoneNumber('9845099991');
      expect(foundByPhone).not.toBeNull();
      expect(foundByPhone?.phoneNumber).toBe('+919845099991');

      await UserRepository.setPhoneVerified(user.id);
      const verified = await UserRepository.findById(user.id);
      expect(verified?.isPhoneVerified).toBe(true);
    });
  });

  describe('TownRepository & Geospatial Query', () => {
    it('should create town and find towns near a coordinate point', async () => {
      const udupi = await TownRepository.create({
        name: 'Udupi',
        state: 'Karnataka',
        center: [74.7421, 13.3409],
      });

      const mangalore = await TownRepository.create({
        name: 'Mangalore',
        state: 'Karnataka',
        center: [74.8560, 12.9141],
      });

      // Query near Udupi center (within 5 km)
      const nearby = await TownRepository.findNearPoint(74.7420, 13.3410, 5000);
      expect(nearby.length).toBe(1);
      expect(nearby[0].name).toBe('Udupi');

      // All active towns
      const allActive = await TownRepository.findAllActive();
      expect(allActive.length).toBe(2);
    });
  });

  describe('RouteRepository & Geospatial Query', () => {
    it('should find routes near a coordinate point', async () => {
      const town = await TownRepository.create({
        name: 'Udupi',
        state: 'Karnataka',
        center: [74.7421, 13.3409],
      });

      await RouteRepository.create({
        townId: town.id,
        name: 'Main Route',
        coordinates: [
          [74.7421, 13.3409],
          [74.7500, 13.3450],
          [74.7600, 13.3500],
        ],
      });

      const nearRoutes = await RouteRepository.findNearPoint(town.id, 74.7422, 13.3410, 1000);
      expect(nearRoutes.length).toBe(1);
      expect(nearRoutes[0].name).toBe('Main Route');
    });
  });

  describe('WaitingPinRepository & Single Active Pin Guarantee', () => {
    it('should automatically supersede prior active pins when creating a new pin', async () => {
      const passenger = await UserRepository.create({
        name: 'Anita Shenoy',
        phoneNumber: '9845099992',
      });
      const town = await TownRepository.create({
        name: 'Town W',
        state: 'Karnataka',
        center: [74.7421, 13.3409],
      });

      // Create first active pin
      const firstPin = await WaitingPinRepository.create({
        passengerId: passenger.id,
        townId: town.id,
        coordinates: [74.7421, 13.3409],
      });
      expect(firstPin.status).toBe('ACTIVE');

      // Create second pin for same passenger
      const secondPin = await WaitingPinRepository.create({
        passengerId: passenger.id,
        townId: town.id,
        coordinates: [74.7430, 13.3420],
      });
      expect(secondPin.status).toBe('ACTIVE');

      // The first pin must now be CANCELLED, ensuring 1 active pin
      const firstCheck = await WaitingPinRepository.findById(firstPin.id);
      expect(firstCheck?.status).toBe('CANCELLED');

      // Only second pin is active
      const activePins = await WaitingPinRepository.findActiveByTown(town.id);
      expect(activePins.length).toBe(1);
      expect(activePins[0].id).toBe(secondPin.id);
    });

    it('should allow passenger to cancel their own active pin', async () => {
      const passenger = await UserRepository.create({
        name: 'Mahesh Passenger',
        phoneNumber: '9845099993',
      });
      const town = await TownRepository.create({
        name: 'Town C',
        state: 'Karnataka',
        center: [74.7421, 13.3409],
      });

      const pin = await WaitingPinRepository.create({
        passengerId: passenger.id,
        townId: town.id,
        coordinates: [74.7421, 13.3409],
      });

      // Another user cannot cancel Mahesh's pin
      const invalidCancel = await WaitingPinRepository.cancelPin(pin.id, '64f000000000000000000000');
      expect(invalidCancel).toBeNull();

      // Mahesh cancels his own pin
      const cancelled = await WaitingPinRepository.cancelPin(pin.id, passenger.id);
      expect(cancelled).not.toBeNull();
      expect(cancelled?.status).toBe('CANCELLED');
    });

    it('should exclude expired pins even before MongoDB background TTL runs', async () => {
      const passenger = await UserRepository.create({
        name: 'Deepak Passenger',
        phoneNumber: '9845099994',
      });
      const town = await TownRepository.create({
        name: 'Town Exp',
        state: 'Karnataka',
        center: [74.7421, 13.3409],
      });

      // Pin created with negative TTL (already expired)
      const pin = await WaitingPinRepository.create({
        passengerId: passenger.id,
        townId: town.id,
        coordinates: [74.7421, 13.3409],
        ttlMinutes: -1,
      });

      const activePins = await WaitingPinRepository.findActiveByTown(town.id);
      expect(activePins.some((p) => p.id === pin.id)).toBe(false);
    });
  });

  describe('VehicleLocationRepository & Bounded Current-Location Tracking', () => {
    it('should upsert single current location and maintain capped breadcrumbs', async () => {
      const user = await UserRepository.create({ name: 'Auto Driver V', phoneNumber: '9845099995', role: 'DRIVER' });
      const driver = await DriverRepository.create({ userId: user.id });
      const vehicle = await VehicleRepository.create({ driverId: driver.id, registrationNumber: 'KA20TRK1' });
      const town = await TownRepository.create({ name: 'Town Track', state: 'Karnataka', center: [74.7421, 13.3409] });

      // First GPS ping
      const ping1 = await VehicleLocationRepository.updateCurrentLocation({
        vehicleId: vehicle.id,
        driverId: driver.id,
        townId: town.id,
        coordinates: [74.7421, 13.3409],
        heading: 0,
        speed: 20,
      });
      expect(ping1.recentBreadcrumbs.length).toBe(1);

      // Send 12 updates to test bounded breadcrumb capping (max 10)
      for (let i = 2; i <= 12; i++) {
        await VehicleLocationRepository.updateCurrentLocation({
          vehicleId: vehicle.id,
          driverId: driver.id,
          townId: town.id,
          coordinates: [74.7421 + i * 0.0005, 13.3409 + i * 0.0005],
          heading: 45,
          speed: 25,
        });
      }

      const finalLocation = await VehicleLocationRepository.findByVehicleId(vehicle.id);
      expect(finalLocation).not.toBeNull();
      // Only 1 document exists for this vehicle
      const totalDocs = await VehicleLocation.countDocuments({ vehicleId: vehicle.id });
      expect(totalDocs).toBe(1);
      // Breadcrumbs capped at 10
      expect(finalLocation?.recentBreadcrumbs.length).toBe(10);
      expect(finalLocation?.isFresh).toBe(true);

      // Verify active vehicles in town
      const activeInTown = await VehicleLocationRepository.findActiveInTown(town.id, 2);
      expect(activeInTown.length).toBe(1);
      expect(activeInTown[0].vehicleId).toBe(vehicle.id);
    });
  });

  describe('ReportRepository', () => {
    it('should create and list reports with status updates', async () => {
      const reporter = await UserRepository.create({ name: 'User R', phoneNumber: '9845099996' });
      const report = await ReportRepository.create({
        reporterId: reporter.id,
        reason: 'SAFETY_CONCERN',
        description: 'Rash driving observed near junction.',
      });

      expect(report.status).toBe('OPEN');

      const reports = await ReportRepository.listReports({ status: 'OPEN' });
      expect(reports.length).toBeGreaterThanOrEqual(1);

      const reviewed = await ReportRepository.updateStatus(report.id, 'REVIEWING', 'Noted by admin');
      expect(reviewed?.status).toBe('REVIEWING');
      expect(reviewed?.adminNotes).toBe('Noted by admin');
    });
  });
});

