import { z } from 'zod';
import { OPPORTUNITY_STAGES } from '../../constants/crm-stages';

export const CreateOpportunitySchema = z.object({
  title: z.string().min(1, 'Title is required.'),
  stage: z.enum(OPPORTUNITY_STAGES).default('prospect'),
  value: z.coerce.number().nonnegative('Value must be a positive number or zero.').default(0),
  probability: z.coerce.number().min(0, 'Probability cannot be less than 0.').max(100, 'Probability cannot exceed 100.').optional().nullable().transform(v => v === null ? undefined : v),
  expected_close_date: z.string().optional().nullable(),
  partner_id: z.string().uuid('Invalid partner ID.').optional().nullable(),
  contact_id: z.string().uuid('Invalid contact ID.').optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const UpdateOpportunitySchema = CreateOpportunitySchema.partial();
