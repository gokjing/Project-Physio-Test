import { NextRequest } from 'next/server';
import { createManagedUser, listManagedUsers } from '../../../../lib/admin/users';
import { created, err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { requireAuth, requireFunctionPermission, requireRole } from '../../../../lib/supabase/permissions';
import { AdminUsersQuerySchema, CreateAdminUserSchema } from '../../../../lib/validations/admin';
import { FunctionPermission } from '../../../../constants/function-permissions';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    requireRole(user, ['admin', 'super_admin']);
    await requireFunctionPermission(user, 'admin.users.read');

    const parsed = AdminUsersQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid admin users query.', parsed.error.flatten());
    }

    const result = await listManagedUsers(user, {
      locationId: parsed.data.location_id,
      page: parsed.data.page,
      limit: parsed.data.limit,
    });

    return ok(result.users, {
      total: result.total,
      page: parsed.data.page,
      limit: parsed.data.limit,
      pages: Math.ceil(result.total / parsed.data.limit),
    });
  } catch (error: any) {
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    requireRole(user, ['super_admin']);
    await requireFunctionPermission(user, 'admin.users.write');

    const parsed = CreateAdminUserSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Invalid account payload.', parsed.error.flatten());
    }

    const inviteRedirectTo = `${request.nextUrl.origin}/auth/callback?next=/reset-password`;

    return created(await createManagedUser(user, {
      ...parsed.data,
      invite_redirect_to: inviteRedirectTo,
      permissions: parsed.data.permissions as FunctionPermission[] | undefined,
    }));
  } catch (error: any) {
    return err(error);
  }
}
