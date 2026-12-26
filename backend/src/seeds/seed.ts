import mongoose from 'mongoose';
import { config } from '../config';
import { Town } from '../models/Town';
import { Route } from '../models/Route';
import { IGeoPolygon } from '../types/geo';

export async function runSeed(): Promise<{ townCount: number; routeCount: number }> {
  // 1. Seed Sample Town: Udupi, Karnataka
  // Boundary represents a bounding polygon covering Udupi town and surrounding localities
  const sampleBoundary: IGeoPolygon = {
    type: 'Polygon',
    coordinates: [
      [
        [74.7000, 13.3000],
        [74.7800, 13.3000],
        [74.7900, 13.3800],
        [74.7100, 13.3800],
        [74.7000, 13.3000], // Closed loop
      ],
    ],
  };

  const townDoc = await Town.findOneAndUpdate(
    { name: 'Udupi', state: 'Karnataka' },
    {
      $set: {
        country: 'India',
        center: {
          type: 'Point',
          coordinates: [74.7421, 13.3409], // [lng, lat]
        },
        boundary: sampleBoundary,
        isActive: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  console.log(`📍 Seeded Town: ${townDoc.name}, ${townDoc.state} (ID: ${townDoc._id})`);

  // 2. Seed Sample Routes for Udupi
  // Route A: City Bus Stand to Manipal Tiger Circle
  const routeA = await Route.findOneAndUpdate(
    { townId: townDoc._id, name: 'City Bus Stand to Manipal Tiger Circle' },
    {
      $set: {
        geometry: {
          type: 'LineString',
          coordinates: [
            [74.7421, 13.3409], // City Bus Stand
            [74.7550, 13.3450], // Kalsanka Junction
            [74.7700, 13.3510], // Indrali
            [74.7873, 13.3525], // Manipal Tiger Circle
          ],
        },
        directions: ['OUTBOUND', 'INBOUND'],
        isActive: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // Route B: Service Bus Stand to Malpe Beach
  const routeB = await Route.findOneAndUpdate(
    { townId: townDoc._id, name: 'Service Bus Stand to Malpe Beach' },
    {
      $set: {
        geometry: {
          type: 'LineString',
          coordinates: [
            [74.7450, 13.3380], // Service Bus Stand
            [74.7280, 13.3420], // Karavali Junction
            [74.7120, 13.3490], // Santhekatte / Adi Udupi
            [74.7010, 13.3540], // Malpe Beach
          ],
        },
        directions: ['OUTBOUND', 'INBOUND'],
        isActive: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  console.log(`🛣️ Seeded Routes: "${routeA.name}", "${routeB.name}"`);

  return { townCount: 1, routeCount: 2 };
}

// When executed directly via CLI
if (require.main === module) {
  (async () => {
    try {
      console.log('Connecting to database for seeding...');
      await mongoose.connect(config.mongodbUri);
      await runSeed();
      console.log('✅ Seeding completed successfully.');
      await mongoose.connection.close();
      process.exit(0);
    } catch (err) {
      console.error('❌ Seeding failed:', err);
      process.exit(1);
    }
  })();
}

