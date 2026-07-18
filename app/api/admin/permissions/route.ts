import { err, ok } from '../../../../lib/api/response';
import { getPermissionCatalog } from '../../../../lib/admin/users';
import { requireAuth, requireRole } from '../../../../lib/supabase/permissions';

export async function GET() {
  try {
    const user = await requireAuth();
    requireRole(user, ['super_admin']);
    return ok(getPermissionCatalog());
  } catch (error: any) {
    return err(error);
  }
}
