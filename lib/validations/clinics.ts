import { z } from 'zod';

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD.').refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Date must be valid.');

const RangeSchema = z.object({
  from: IsoDateSchema,
  to: IsoDateSchema,
}).refine(data => data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export const ClinicNetworkQuerySchema = RangeSchema;

export const ClinicBookingsQuerySchema = RangeSchema.extend({
  location_id: z.union([z.string().uuid('Invalid location ID.'), z.literal('all')]).optional(),
  granularity: z.enum(['day', 'week', 'month']).default('day'),
});

export const ClinicUtilizationQuerySchema = RangeSchema.extend({
  location_id: z.union([z.string().uuid('Invalid location ID.'), z.literal('all')]).optional(),
  therapist_id: z.string().uuid('Invalid therapist ID.').optional(),
});

export const ClinicBacklogQuerySchema = z.object({
  location_id: z.union([z.string().uuid('Invalid location ID.'), z.literal('all')]).optional(),
  q: z.string().trim().max(120, 'Search is too long.').optional(),
  min_remaining: z.coerce.number().min(0).max(9999).default(1),
});
