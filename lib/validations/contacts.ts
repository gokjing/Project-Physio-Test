import { z } from 'zod';

export const CreateContactSchema = z.object({
  partner_id: z.string().uuid('Invalid partner ID.'),
  first_name: z.string().min(1, 'First name is required.'),
  last_name: z.string().min(1, 'Last name is required.'),
  email: z.string().email('Invalid email address.').or(z.literal('')).optional().nullable(),
  phone: z.string().optional().nullable(),
  job_title: z.string().optional().nullable(),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
  notes: z.string().optional().nullable(),
});

export const UpdateContactSchema = CreateContactSchema.partial();

export const ListContactsQuerySchema = z.object({
  partner_id: z.string().uuid('Invalid partner ID.').optional(),
  search: z.string().optional(),
  status: z.enum(['active', 'inactive', 'archived', 'all']).default('active'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().default(10),
});
