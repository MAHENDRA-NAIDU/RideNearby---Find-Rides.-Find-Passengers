/**
 * Zod validation schemas for Driver & Vehicle APIs (Milestone 4).
 */
import { z } from 'zod';

export const RegisterDriverSchema = z.object({
  // Additional driver profile fields can be added here in future milestones.
  // For now, the driver profile is created from the authenticated user's identity.
});

export const UpdateDriverProfileSchema = z.object({
  // Reserved for future profile field updates (display name, notes, etc.)
});

export const SelectRouteSchema = z.object({
  routeId: z.string().length(24, 'Invalid route ID'),
  direction: z.enum(['OUTBOUND', 'INBOUND', 'ROUND'], {
    errorMap: () => ({ message: 'Direction must be OUTBOUND, INBOUND, or ROUND' }),
  }),
});

export const StartDutySchema = z.object({
  vehicleId: z.string().length(24, 'Invalid vehicle ID'),
});

export const RegisterVehicleSchema = z.object({
  vehicleType: z
    .enum(['AUTO_RICKSHAW', 'TAXI', 'CAB', 'BIKE', 'MINIBUS', 'OTHER'], {
      errorMap: () => ({ message: 'Vehicle type must be AUTO_RICKSHAW, TAXI, CAB, BIKE, MINIBUS, or OTHER' }),
    })
    .optional()
    .default('AUTO_RICKSHAW'),
  registrationNumber: z
    .string()
    .trim()
    .min(5, 'Registration number must be at least 5 characters')
    .max(15, 'Registration number cannot exceed 15 characters')
    .regex(/^[A-Za-z0-9\s\-]+$/, 'Registration number may only contain letters, digits, spaces and hyphens'),
  capacity: z.number().int().min(1).max(50).optional(),
  rcPhotoDataUrl: z.string().optional(),
  vehiclePhotoDataUrl: z.string().optional(),
});

export const SubmitDriverKycSchema = z.object({
  licenseNumber: z
    .string()
    .trim()
    .min(6, 'Driving License number must be at least 6 characters')
    .max(30, 'Driving License number cannot exceed 30 characters')
    .regex(/^[A-Za-z0-9\-\s]+$/, 'Driving License number may only contain letters, digits, spaces, and hyphens'),
  licenseFrontDataUrl: z.string().min(20, 'Driving License front photo is required'),
  licenseBackDataUrl: z.string().optional(),
  selfieDataUrl: z.string().min(20, 'Driver selfie photo is required'),
});

export const UpdateVehicleSchema = z.object({
  vehicleType: z.enum(['AUTO_RICKSHAW', 'TAXI', 'CAB', 'BIKE', 'MINIBUS', 'OTHER']).optional(),
  capacity: z.number().int().min(1).max(50).optional(),
  isActive: z.boolean().optional(),
});

export const AdminVerifyDriverSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export const AdminRejectDriverSchema = z.object({
  reason: z.string().trim().min(5, 'Rejection reason must be at least 5 characters').max(500),
});

export const AdminVerifyVehicleSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export const AdminRejectVehicleSchema = z.object({
  reason: z.string().trim().min(5, 'Rejection reason must be at least 5 characters').max(500),
});

export type RegisterVehicleInput = z.infer<typeof RegisterVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof UpdateVehicleSchema>;
export type SelectRouteInput = z.infer<typeof SelectRouteSchema>;
export type StartDutyInput = z.infer<typeof StartDutySchema>;

