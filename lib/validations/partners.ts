import { z } from 'zod';
import { PARTNER_STAGES } from '../../constants/partner-stages';

const PartnerCategorySchema = z.enum(['Clinical', 'Non-clinical']);
const PartnerStageSchema = z.enum(PARTNER_STAGES);

export const CreatePartnerSchema = z.object({
  company_name: z.string().min(1, 'Company name is required.'),
  preferred_name: z.string().optional().nullable(),
  referred_name: z.string().optional().nullable(),
  created_at: z.string().optional().nullable(), // Manager-provided date string
  referral_id: z.string().nullable().optional(), // Optional, generated if not provided
  partner_category: PartnerCategorySchema.default('Clinical'),
  partner_stage: PartnerStageSchema.default('Prospect'),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
  address: z.string().optional().nullable(),
  website: z.string().url('Invalid website URL.').or(z.literal('')).optional().nullable(),
  notes: z.string().optional().nullable(),
  commission_rate: z.coerce.number().nonnegative('Commission rate must be 0 or more.').default(0),
  
  // Integrated contact person fields (optional, synced to contacts table)
  key_contact_first_name: z.string().optional().nullable(),
  key_contact_last_name: z.string().optional().nullable(),
  key_contact_email: z.string().email('Invalid email address.').or(z.literal('')).optional().nullable(),
  key_contact_phone: z.string().optional().nullable(),
  key_contact_job_title: z.string().optional().nullable(),

  last_touch_date: z.string().optional().nullable(),
  contact_interval: z.coerce.number().int().positive('Contact interval must be a positive number.').optional().nullable(),
});

export const UpdatePartnerSchema = CreatePartnerSchema.partial();

export const ListPartnersQuerySchema = z.object({
  search: z.string().optional(),
  status: z.enum(['active', 'inactive', 'archived', 'all']).default('all'),
  partner_category: z.enum(['Clinical', 'Non-clinical', 'all']).default('all').optional(),
  partner_stage: z.enum(['all', ...PARTNER_STAGES]).default('all').optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().default(10),
});
