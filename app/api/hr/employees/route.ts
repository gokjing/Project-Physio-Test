import { NextRequest } from 'next/server';
import { created, err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { createEmployee, listEmployees } from '../../../../lib/hr/employees';
import { requireAnyFunctionPermission, requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { CreateEmployeeSchema } from '../../../../lib/validations/hr';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['hr.employees.read', 'hr.abr.read']);

    return ok(await listEmployees());
  } catch (error: any) {
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'hr.employees.write');

    const parsed = CreateEmployeeSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.flatten());
    }

    return created(await createEmployee(parsed.data));
  } catch (error: any) {
    return err(error);
  }
}
