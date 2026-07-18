import { notFound } from 'next/navigation';
import { DashboardPagePermission } from '../../constants/dashboard-access';
import { FunctionPermission } from '../../constants/function-permissions';
import { ForbiddenError } from '../api/errors';
import { requireAnyFunctionPermission, requireAuth, requireRole } from './permissions';

export async function requireDashboardPageAccess(permission: DashboardPagePermission) {
  const user = await requireAuth();
  try {
    await requireAnyFunctionPermission(user, [permission as FunctionPermission]);
  } catch (error) {
    if (error instanceof ForbiddenError) {
      notFound();
    }
    throw error;
  }
}

export async function requireSuperAdminPageAccess() {
  const user = await requireAuth();
  try {
    requireRole(user, ['super_admin']);
  } catch (error) {
    if (error instanceof ForbiddenError) {
      notFound();
    }
    throw error;
  }
}
