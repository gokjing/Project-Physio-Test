import { z } from 'zod';

export const CreateMappingSchema = z.object({
  type: z.enum(['therapist', 'service', 'partner', 'contact']),
  erp_code: z.string().min(1, 'ERP reference code or name is required.'),
  internal_id: z.string().uuid('Invalid internal database reference UUID.'),
});

export type CreateMappingInput = z.infer<typeof CreateMappingSchema>;
