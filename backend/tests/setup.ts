import mongoose from 'mongoose';

import { config } from '../src/config';

// Global test setup and teardown
beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const testDbUri = process.env.MONGODB_URI_TEST || config.mongodbUri.replace(/\/[^/]+$/, '/ridenearby_test');
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(testDbUri);
  }
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
});
