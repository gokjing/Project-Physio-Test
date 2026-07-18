import { NextRequest } from 'next/server';
import { replaceUserPermissions } from '../../../../../../lib/admin/users';
import { err, ok } from '../../../../../../lib/api/response';
import { ValidationError } from '../../../../../../lib/api/errors';
import { requireAuth, requireFunctionPermission, requireRole } from '../../../../../../lib/supabase/permissions';
import { UpdateUserPermissionsSchema } from '../../../../../../lib/validations/admin';
import { FunctionPermission } from '../../../../../../constants/function-permissions';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    requireRole(user, ['super_admin']);
    await requireFunctionPermission(user, 'admin.users.write');

    const parsed = UpdateUserPermissionsSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Invalid permission payload.', parsed.error.flatten());
    }

    return ok(await replaceUserPermissions(
      user,
      params.id,
      parsed.data.permissions as FunctionPermission[]
    ));
  } catch (error: any) {
    return err(error);
  }
}
