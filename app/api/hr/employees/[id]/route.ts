import { NextRequest } from 'next/server';
import { err, ok } from '../../../../../lib/api/response';
import { ValidationError } from '../../../../../lib/api/errors';
import { archiveEmployee, updateEmployee } from '../../../../../lib/hr/employees';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';
import { UpdateEmployeeSchema } from '../../../../../lib/validations/hr';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'hr.employees.write');

    const parsed = UpdateEmployeeSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.flatten());
    }

    return ok(await updateEmployee(params.id, parsed.data));
  } catch (error: any) {
    return err(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'hr.employees.write');

    return ok(await archiveEmployee(params.id));
  } catch (error: any) {
    return err(error);
  }
}
