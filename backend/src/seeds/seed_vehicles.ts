import mongoose, { Types } from 'mongoose';
import { config } from '../config';
import { User } from '../models/User';
import { Driver } from '../models/Driver';
import { Vehicle } from '../models/Vehicle';
import { Town } from '../models/Town';
import { Route } from '../models/Route';
import { VehicleLocation } from '../models/VehicleLocation';

export async function seedVehiclesAndDrivers(): Promise<void> {
  console.log('🌱 Seeding sample active drivers, vehicles, and live locations...');

  const town = await Town.findOne({ name: 'Udupi' }).exec();
  if (!town) {
    console.error('❌ Town "Udupi" not found. Run base seed first.');
    return;
  }

  const routes = await Route.find({ townId: town._id }).exec();
  const routeA = routes.find((r) => r.name.includes('Manipal')) || routes[0];
  const routeB = routes.find((r) => r.name.includes('Malpe')) || routes[1] || routes[0];

  const sampleDrivers = [
    {
      name: 'Ramesh Poojary',
      phone: '+919845011111',
      vehicleType: 'AUTO_RICKSHAW' as const,
      regNumber: 'KA20B4821',
      capacity: 3,
      route: routeA,
      direction: 'OUTBOUND' as const,
      coordinates: [74.7550, 13.3450] as [number, number], // Kalsanka Junction
      heading: 85,
      speed: 24,
    },
    {
      name: 'Santosh Nayak',
      phone: '+919845022222',
      vehicleType: 'TAXI' as const,
      regNumber: 'KA20C1204',
      capacity: 4,
      route: routeA,
      direction: 'OUTBOUND' as const,
      coordinates: [74.7430, 13.3415] as [number, number], // Near City Bus Stand
      heading: 90,
      speed: 32,
    },
    {
      name: 'Anand Shetty',
      phone: '+919845033333',
      vehicleType: 'AUTO_RICKSHAW' as const,
      regNumber: 'KA20B8892',
      capacity: 3,
      route: routeB,
      direction: 'OUTBOUND' as const,
      coordinates: [74.7280, 13.3420] as [number, number], // Karavali Junction
      heading: 260,
      speed: 28,
    },
    {
      name: 'Vignesh Bhat',
      phone: '+919845044444',
      vehicleType: 'BIKE' as const,
      regNumber: 'KA20E3319',
      capacity: 1,
      route: routeA,
      direction: 'INBOUND' as const,
      coordinates: [74.7820, 13.3520] as [number, number], // Near Manipal Syndicate Circle
      heading: 270,
      speed: 38,
    },
    {
      name: 'Raghavendra Rao',
      phone: '+919845055555',
      vehicleType: 'CAB' as const,
      regNumber: 'KA20C9980',
      capacity: 4,
      route: routeB,
      direction: 'INBOUND' as const,
      coordinates: [74.7120, 13.3490] as [number, number], // Santhekatte
      heading: 110,
      speed: 35,
    },
  ];

  for (const item of sampleDrivers) {
    // 1. User
    let user = await User.findOne({ phoneNumber: item.phone }).exec();
    if (!user) {
      user = new User({
        name: item.name,
        phoneNumber: item.phone,
        role: 'DRIVER',
        isPhoneVerified: true,
        isActive: true,
      });
      await user.save();
    } else {
      user.role = 'DRIVER';
      user.name = item.name;
      await user.save();
    }

    // 2. Driver Profile
    let driver = await Driver.findOne({ userId: user._id }).exec();
    if (!driver) {
      driver = new Driver({
        userId: user._id,
        verificationStatus: 'VERIFIED',
        dutyStatus: 'ON_DUTY',
        selectedRouteId: item.route._id,
        selectedDirection: item.direction,
        verifiedAt: new Date(),
        dutyStartedAt: new Date(),
      });
      await driver.save();
    } else {
      driver.verificationStatus = 'VERIFIED';
      driver.dutyStatus = 'ON_DUTY';
      driver.selectedRouteId = item.route._id;
      driver.selectedDirection = item.direction;
      await driver.save();
    }

    // 3. Vehicle
    let vehicle = await Vehicle.findOne({ registrationNumber: item.regNumber }).exec();
    if (!vehicle) {
      vehicle = new Vehicle({
        driverId: driver._id,
        vehicleType: item.vehicleType,
        registrationNumber: item.regNumber,
        capacity: item.capacity,
        verificationStatus: 'VERIFIED',
        isActive: true,
        verifiedAt: new Date(),
      });
      await vehicle.save();
    } else {
      vehicle.driverId = driver._id;
      vehicle.verificationStatus = 'VERIFIED';
      vehicle.vehicleType = item.vehicleType;
      vehicle.isActive = true;
      await vehicle.save();
    }

    driver.activeVehicleId = vehicle._id as Types.ObjectId;
    await driver.save();

    // 4. VehicleLocation
    await VehicleLocation.findOneAndUpdate(
      { vehicleId: vehicle._id },
      {
        $set: {
          driverId: driver._id,
          townId: town._id,
          location: {
            type: 'Point',
            coordinates: item.coordinates,
          },
          heading: item.heading,
          speed: item.speed,
          recordedAt: new Date(),
          isOnline: true,
          recentBreadcrumbs: [
            {
              location: {
                type: 'Point',
                coordinates: item.coordinates,
              },
              recordedAt: new Date(),
            },
          ],
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    console.log(`🚗 Seeded ${item.vehicleType}: ${item.regNumber} (${item.name}) in ${town.name}`);
  }

  console.log('✅ Successfully seeded active drivers and vehicles.');
}

if (require.main === module) {
  (async () => {
    try {
      await mongoose.connect(config.mongodbUri);
      await seedVehiclesAndDrivers();
      await mongoose.connection.close();
      process.exit(0);
    } catch (err) {
      console.error('❌ Seeding failed:', err);
      process.exit(1);
    }
  })();
}

