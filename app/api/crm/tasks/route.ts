import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { listTasks, createTask } from '../../../../lib/crm/tasks';
import { ListTasksQuerySchema, CreateTaskSchema } from '../../../../lib/validations/tasks';
import { ok, created, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.tasks.read');
    
    // Parse query params
    const { searchParams } = new URL(request.url);
    const rawParams = {
      status: searchParams.get('status') || undefined,
      priority: searchParams.get('priority') || undefined,
      assigned_to: searchParams.get('assigned_to') || undefined,
      partner_id: searchParams.get('partner_id') || undefined,
      contact_id: searchParams.get('contact_id') || undefined,
      opportunity_id: searchParams.get('opportunity_id') || undefined,
      search: searchParams.get('search') || undefined,
      page: searchParams.get('page') || undefined,
      limit: searchParams.get('limit') || undefined,
    };

    const parsed = ListTasksQuerySchema.safeParse(rawParams);
    if (!parsed.success) {
      throw new ValidationError('Invalid query parameters.', parsed.error.format());
    }

    const { tasks, total } = await listTasks(user.location_id, parsed.data, user);
    return ok(tasks, {
      total,
      page: parsed.data.page,
      limit: parsed.data.limit,
      pages: Math.ceil(total / parsed.data.limit),
    });
  } catch (error: any) {
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.tasks.write');
    const body = await request.json();

    const parsed = CreateTaskSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.format());
    }

    const task = await createTask(user.location_id, user.id, parsed.data);
    return created(task);
  } catch (error: any) {
    return err(error);
  }
}
