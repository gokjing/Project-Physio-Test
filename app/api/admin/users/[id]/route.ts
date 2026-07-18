import { NextRequest } from 'next/server';
import { deleteManagedUser } from '../../../../../lib/admin/users';
import { err, ok } from '../../../../../lib/api/response';
import { requireAuth, requireFunctionPermission, requireRole } from '../../../../../lib/supabase/permissions';

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    requireRole(user, ['super_admin']);
    await requireFunctionPermission(user, 'admin.users.write');

    await deleteManagedUser(user, params.id);
    return ok({ success: true });
  } catch (error: any) {
    return err(error);
  }
}
