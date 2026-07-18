import { z } from 'zod';

export const CreateTaskSchema = z.object({
  title: z.string().min(1, 'Title is required.'),
  description: z.string().optional().nullable(),
  status: z.enum(['todo', 'in_progress', 'done', 'archived']).default('todo'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  due_date: z.string().optional().nullable(),
  partner_id: z.string().uuid('Invalid partner ID.').optional().nullable(),
  contact_id: z.string().uuid('Invalid contact ID.').optional().nullable(),
  opportunity_id: z.string().uuid('Invalid opportunity ID.').optional().nullable(),
  assigned_to: z.string().uuid('Invalid assigned user ID.').optional().nullable(),
});

export const UpdateTaskSchema = CreateTaskSchema.partial();

export const ListTasksQuerySchema = z.object({
  status: z.enum(['todo', 'in_progress', 'done', 'archived', 'all']).default('all'),
  priority: z.enum(['low', 'medium', 'high', 'critical', 'all']).default('all'),
  assigned_to: z.string().uuid('Invalid assigned user ID.').optional(),
  partner_id: z.string().uuid('Invalid partner ID.').optional(),
  contact_id: z.string().uuid('Invalid contact ID.').optional(),
  opportunity_id: z.string().uuid('Invalid opportunity ID.').optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().default(10),
});
