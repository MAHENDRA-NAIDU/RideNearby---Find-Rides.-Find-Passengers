/**
 * Zod validation schemas for Route APIs (Milestone 4).
 */
import { z } from 'zod';

const CoordinatePairSchema = z
  .tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
  .describe('[longitude, latitude]');

const VALID_DIRECTIONS = ['OUTBOUND', 'INBOUND', 'ROUND'] as const;

export const CreateRouteSchema = z.object({
  townId: z.string().length(24, 'Invalid town ID'),
  name: z.string().trim().min(2, 'Route name must be at least 2 characters').max(150),
  coordinates: z
    .array(CoordinatePairSchema)
    .min(2, 'A route must have at least 2 coordinate points'),
  directions: z
    .array(z.enum(VALID_DIRECTIONS))
    .min(1, 'At least one direction is required')
    .optional()
    .default(['OUTBOUND', 'INBOUND']),
});

export const UpdateRouteSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  coordinates: z.array(CoordinatePairSchema).min(2).optional(),
  directions: z.array(z.enum(VALID_DIRECTIONS)).min(1).optional(),
  isActive: z.boolean().optional(),
});

export type CreateRouteInput = z.infer<typeof CreateRouteSchema>;
export type UpdateRouteInput = z.infer<typeof UpdateRouteSchema>;

