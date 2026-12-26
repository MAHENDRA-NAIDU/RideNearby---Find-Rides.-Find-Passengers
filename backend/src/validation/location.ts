/**
 * Zod validation schemas for Live Vehicle Location APIs (Milestone 5).
 */
import { z } from 'zod';

const CoordinatePairSchema = z
  .tuple([
    z.number().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180'),
    z.number().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90'),
  ])
  .describe('[longitude, latitude]');

export const UpdateLocationSchema = z.object({
  vehicleId: z.string().length(24, 'Invalid vehicle ID format'),
  coordinates: CoordinatePairSchema,
  heading: z.number().min(0).max(360).optional().default(0),
  speed: z.number().min(0, 'Speed cannot be negative').optional().default(0),
  recordedAt: z
    .string()
    .datetime({ offset: true })
    .optional()
    .or(z.string().datetime().optional()),
});

export const NearbyLocationsSchema = z.object({
  townId: z.string().length(24, 'Invalid town ID format'),
  lng: z.coerce.number().min(-180).max(180),
  lat: z.coerce.number().min(-90).max(90),
  radius: z.coerce.number().min(100).max(25000).optional().default(5000),
  limit: z.coerce.number().min(1).max(100).optional().default(50),
});

export const TownLocationsSchema = z.object({
  limit: z.coerce.number().min(1).max(100).optional().default(50),
});

export type UpdateLocationInput = z.infer<typeof UpdateLocationSchema>;
export type NearbyLocationsInput = z.infer<typeof NearbyLocationsSchema>;

