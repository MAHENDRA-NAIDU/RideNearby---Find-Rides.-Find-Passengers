import { runSeed } from '../src/seeds/seed';
import { Town, Route } from '../src/models';

describe('Milestone 2 - Seed Script Idempotency Tests', () => {
  it('should seed sample town and routes cleanly on first run', async () => {
    // Clear towns and routes before test
    await Town.deleteMany({});
    await Route.deleteMany({});

    const result1 = await runSeed();
    expect(result1.townCount).toBe(1);
    expect(result1.routeCount).toBe(2);

    const townCount1 = await Town.countDocuments({ name: 'Udupi' });
    const routeCount1 = await Route.countDocuments({});
    expect(townCount1).toBe(1);
    expect(routeCount1).toBe(2);
  });

  it('should be safe to rerun without creating duplicate documents', async () => {
    // Run seed second time
    const result2 = await runSeed();
    expect(result2.townCount).toBe(1);
    expect(result2.routeCount).toBe(2);

    // Verify document counts remain identical (no duplicates)
    const townCount2 = await Town.countDocuments({ name: 'Udupi' });
    const routeCount2 = await Route.countDocuments({});
    expect(townCount2).toBe(1);
    expect(routeCount2).toBe(2);
  });
});

