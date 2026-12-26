/**
 * Zod validation schemas for Town APIs (Milestone 4).
 */
import { z } from 'zod';

const CoordinatesSchema = z
  .tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
  .describe('[longitude, latitude]');

export const CreateTownSchema = z.object({
  name: z.string().trim().min(2, 'Town name must be at least 2 characters').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  country: z.string().trim().max(100).optional().default('India'),
  center: CoordinatesSchema,
  boundary: z
    .object({
      type: z.enum(['Polygon', 'MultiPolygon']),
      coordinates: z.any(),
    })
    .optional(),
});

export const UpdateTownSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(100).optional(),
  country: z.string().trim().max(100).optional(),
  center: CoordinatesSchema.optional(),
  boundary: z
    .object({
      type: z.enum(['Polygon', 'MultiPolygon']),
      coordinates: z.any(),
    })
    .optional()
    .nullable(),
  isActive: z.boolean().optional(),
});

export const TownSearchSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  state: z.string().trim().max(100).optional(),
});

export type CreateTownInput = z.infer<typeof CreateTownSchema>;
export type UpdateTownInput = z.infer<typeof UpdateTownSchema>;

