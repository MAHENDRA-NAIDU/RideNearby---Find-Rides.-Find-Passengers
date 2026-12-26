import mongoose from 'mongoose';
import { config } from '../config';
import { VehicleLocation } from '../models/VehicleLocation';
import { Driver } from '../models/Driver';
import { User } from '../models/User';
import { Vehicle } from '../models/Vehicle';

export async function clearDemoVehicles(): Promise<void> {
  console.log('🧹 Clearing demo vehicles and locations...');

  // Remove all live vehicle locations so map shows real-time active drivers only
  const deletedLocations = await VehicleLocation.deleteMany({}).exec();
  console.log(`Deleted ${deletedLocations.deletedCount} vehicle location pings.`);

  // Set all drivers to OFF_DUTY by default
  const updatedDrivers = await Driver.updateMany(
    {},
    { $set: { dutyStatus: 'OFF_DUTY', isAvailable: false } }
  ).exec();
  console.log(`Set ${updatedDrivers.modifiedCount} drivers to OFF_DUTY.`);

  // Remove the seeded demo user accounts and demo vehicles
  const demoPhones = [
    '+919845011111',
    '+919845022222',
    '+919845033333',
    '+919845044444',
    '+919845055555',
  ];

  const demoUsers = await User.find({ phoneNumber: { $in: demoPhones } }).exec();
  const demoUserIds = demoUsers.map((u) => u._id);

  if (demoUserIds.length > 0) {
    const demoDrivers = await Driver.find({ userId: { $in: demoUserIds } }).exec();
    const demoDriverIds = demoDrivers.map((d) => d._id);

    await Vehicle.deleteMany({ driverId: { $in: demoDriverIds } }).exec();
    await Driver.deleteMany({ _id: { $in: demoDriverIds } }).exec();
    await User.deleteMany({ _id: { $in: demoUserIds } }).exec();
    console.log(`Removed ${demoUsers.length} demo driver accounts and their vehicles.`);
  }

  console.log('✅ All fake demo data cleared. Ready for 100% genuine real-time drivers.');
}

if (require.main === module) {
  (async () => {
    try {
      await mongoose.connect(config.mongodbUri);
      await clearDemoVehicles();
      await mongoose.connection.close();
      process.exit(0);
    } catch (err) {
      console.error('❌ Failed to clear demo data:', err);
      process.exit(1);
    }
  })();
}
