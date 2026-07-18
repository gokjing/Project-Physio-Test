import { z } from 'zod';

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD.').refine(value => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Date must be valid.');

export const ServiceCategorySchema = z.enum([
  'Physiotherapy',
  'Acupuncture',
  'Consultation',
  'Sports Therapy',
  'MSK Rehab',
  'Cardiac Rehab',
  'Neuro Rehab',
  'Stroke Rehab',
  'Home Physio',
]);

export const ServiceTypeSchema = z.enum(['At Center', 'At Home', 'Onsite']);

const SharedAnalyticsFiltersSchema = z.object({
  location_id: z.union([z.string().uuid(), z.literal('all')]).optional(),
  product_type: z.enum(['overall', 'service', 'product']).default('overall'),
  service_type: ServiceTypeSchema.optional(),
  service_category: ServiceCategorySchema.optional(),
}).refine(data => !data.service_category || data.product_type === 'service', {
  message: 'service_category only applies when product_type is service.',
  path: ['service_category'],
}).refine(data => !data.service_type || data.product_type !== 'product', {
  message: 'service_type only applies to service analytics.',
  path: ['service_type'],
});

export const PerformanceQuerySchema = SharedAnalyticsFiltersSchema.extend({
  from: IsoDateSchema.optional(),
  to: IsoDateSchema.optional(),
}).refine(data => !data.from || !data.to || data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export const DailyPerformanceQuerySchema = SharedAnalyticsFiltersSchema.extend({
  from: IsoDateSchema,
  to: IsoDateSchema,
  therapist_id: z.union([z.string().uuid('Invalid therapist ID.'), z.literal('')]).optional(),
}).refine(data => data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export const TherapistQuerySchema = z.object({
  from: IsoDateSchema,
  to: IsoDateSchema,
  location_id: z.union([z.string().uuid(), z.literal('all')]).optional(),
  therapist_id: z.string().uuid('Invalid therapist ID.').optional(),
  view: z.enum(['dashboard']).optional(),
}).refine(data => data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export const PerformanceInsightsQuerySchema = z.object({
  from: IsoDateSchema,
  to: IsoDateSchema,
  location_id: z.union([z.string().uuid(), z.literal('all')]).optional(),
  source_category: z.string().trim().max(120).optional(),
  source_detail: z.string().trim().max(255).optional(),
  service_category: ServiceCategorySchema.optional(),
}).refine(data => data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export const OperationsDailyQuerySchema = z.object({
  from: IsoDateSchema,
  to: IsoDateSchema,
  location_id: z.union([z.string().uuid(), z.literal('all')]).optional(),
  therapist_id: z.union([z.string().uuid(), z.literal('')]).optional(),
  service_type: z.union([ServiceTypeSchema, z.literal('')]).optional(),
  service_category: z.union([ServiceCategorySchema, z.literal('')]).optional(),
}).refine(data => data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});

export const OperationsDailyTherapistsQuerySchema = z.object({
  from: IsoDateSchema,
  to: IsoDateSchema,
  location_id: z.union([z.string().uuid(), z.literal('all')]).optional(),
}).refine(data => data.from <= data.to, {
  message: 'from must be on or before to.',
  path: ['from'],
});
