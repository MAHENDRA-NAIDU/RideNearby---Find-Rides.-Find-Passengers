/**
 * Zod validation schemas for Passenger Waiting Pin APIs (Milestone 5).
 */
import { z } from 'zod';

const CoordinatePairSchema = z
  .tuple([
    z.number().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180'),
    z.number().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90'),
  ])
  .describe('[longitude, latitude]');

export const CreateWaitingPinSchema = z.object({
  townId: z.string().length(24, 'Invalid town ID format'),
  coordinates: CoordinatePairSchema,
});

export const NearbyPinsSchema = z.object({
  townId: z.string().length(24, 'Invalid town ID format'),
  lng: z.coerce.number().min(-180).max(180).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  radius: z.coerce.number().min(100).max(10000).optional().default(3000),
});

export type CreateWaitingPinInput = z.infer<typeof CreateWaitingPinSchema>;
export type NearbyPinsInput = z.infer<typeof NearbyPinsSchema>;

