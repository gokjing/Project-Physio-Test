import { z } from 'zod';
import { FUNCTION_PERMISSION_KEYS } from '../../constants/function-permissions';

const UserRoleSchema = z.enum(['super_admin', 'admin', 'manager', 'staff']);
const PermissionSchema = z.enum(FUNCTION_PERMISSION_KEYS as [string, ...string[]]);

export const AdminUsersQuerySchema = z.object({
  location_id: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const CreateAdminUserSchema = z.object({
  email: z.string().email(),
  password: z.string().optional(),
  full_name: z.string().trim().min(1).max(255),
  role: UserRoleSchema.default('staff'),
  location_id: z.string().uuid().optional(),
  permissions: z.array(PermissionSchema).optional(),
  email_confirm: z.boolean().default(true),
  send_invite: z.boolean().default(false),
}).refine(
  data => data.send_invite || (data.password && data.password.length >= 8),
  {
    message: 'Password must be at least 8 characters.',
    path: ['password'],
  }
);

export const UpdateUserPermissionsSchema = z.object({
  permissions: z.array(PermissionSchema).default([]),
});
