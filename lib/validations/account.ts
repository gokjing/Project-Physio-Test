import { z } from 'zod';

export const UpdateAccountProfileSchema = z.object({
  avatar_url: z.string().url().nullable().optional().or(z.literal('')),
  full_name: z.string().trim().min(1, 'Full name is required.').max(255),
});

export const ChangeAccountPasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required.'),
  new_password: z.string().min(8, 'New password must be at least 8 characters.'),
});
