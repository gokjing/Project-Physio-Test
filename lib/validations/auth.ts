import { z } from 'zod';

export const PasswordResetRequestSchema = z.object({
  email: z.string().email(),
});

export const PasswordResetConfirmSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});
