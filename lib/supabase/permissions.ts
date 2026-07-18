import { getCurrentUser } from './auth';
import { AuthUser, UserRole } from '../../types/auth';
import { UnauthorizedError, ForbiddenError } from '../api/errors';
import { FunctionPermission } from '../../constants/function-permissions';
import { createAdminClient } from './server';

export async function requireAuth(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new UnauthorizedError();
  }
  return user;
}

export function requireRole(user: AuthUser, allowedRoles: UserRole[]): void {
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError(`Role ${user.role} is not authorized for this operation.`);
  }
}

export function requireLocation(user: AuthUser, locationId: string): void {
  if (user.role === 'super_admin') {
    return; // Bypass check for super_admin
  }
  if (user.location_id !== locationId) {
    throw new ForbiddenError('You do not have access to this location.');
  }
}

export async function requireFunctionPermission(
  user: AuthUser,
  permission: FunctionPermission
): Promise<void> {
  await requireAnyFunctionPermission(user, [permission]);
}

export async function requireAnyFunctionPermission(
  user: AuthUser,
  permissions: readonly FunctionPermission[]
): Promise<void> {
  if (user.role === 'super_admin' || user.role === 'admin') {
    return;
  }

  if (!permissions.length) {
    throw new ForbiddenError('No function permissions were provided.');
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('user_function_permissions')
    .select('permission_key')
    .eq('user_id', user.id)
    .in('permission_key', [...permissions])
    .limit(1);

  if (error || !data?.length) {
    throw new ForbiddenError(`Missing function permission: ${permissions.join(' or ')}.`);
  }
}
