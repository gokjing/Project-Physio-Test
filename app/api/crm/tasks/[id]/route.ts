import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';
import { getTask, updateTask, deleteTask } from '../../../../../lib/crm/tasks';
import { UpdateTaskSchema } from '../../../../../lib/validations/tasks';
import { ok, err } from '../../../../../lib/api/response';
import { ValidationError } from '../../../../../lib/api/errors';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.tasks.read');
    const task = await getTask(user.location_id, params.id, user);
    return ok(task);
  } catch (error: any) {
    return err(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.tasks.write');
    const body = await request.json();

    const parsed = UpdateTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.format());
    }

    const task = await updateTask(user.location_id, params.id, parsed.data, user);
    return ok(task);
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
    await requireFunctionPermission(user, 'crm.tasks.write');
    const task = await deleteTask(user.location_id, params.id, user);
    return ok({ message: 'Task archived successfully.', task });
  } catch (error: any) {
    return err(error);
  }
}
