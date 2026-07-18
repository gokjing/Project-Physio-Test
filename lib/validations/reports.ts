import { z } from 'zod';

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD.').refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Date must be valid.');

export const ReportQuerySchema = z.object({
  from: IsoDateSchema,
  to: IsoDateSchema,
  location_id: z.union([z.string().uuid('Invalid location ID.'), z.literal('all')]).optional(),
  om_id: z.string().uuid('Invalid Operations Manager ID.').optional(),
  partner_id: z.string().uuid('Invalid partner ID.').optional(),
  therapist_id: z.string().uuid('Invalid therapist ID.').optional(),
}).refine(data => data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export type ReportQuery = z.infer<typeof ReportQuerySchema>;
