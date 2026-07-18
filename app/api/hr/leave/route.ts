import { NextRequest } from 'next/server';
import { created, err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { listLeaveRequests, createLeaveRequest, getLeaveSummary, listAllLeaveBalances } from '../../../../lib/hr/leave';
import { CreateLeaveRequestSchema } from '../../../../lib/validations/leave';
import { createClient } from '../../../../lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'hr.leave.read');

    const requests = await listLeaveRequests();
    
    const supabase = createClient();
    const { data: employee } = await supabase
      .from('employees')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    let personalSummary = null;
    if (employee) {
      personalSummary = await getLeaveSummary(employee.id);
    }

    let allBalances = null;
    const isManagerOrAdmin = user.role === 'super_admin' || user.role === 'admin' || user.role === 'manager';
    if (isManagerOrAdmin) {
      allBalances = await listAllLeaveBalances();
    }

    return ok({
      requests,
      personalSummary,
      allBalances,
      isManagerOrAdmin,
      employeeId: employee?.id || null,
    });
  } catch (error: any) {
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    // Allow any employee with basic hr.employees.read to submit a leave request
    await requireFunctionPermission(user, 'hr.leave.read');

    const parsed = CreateLeaveRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.flatten());
    }

    return created(await createLeaveRequest(user.id, parsed.data));
  } catch (error: any) {
    return err(error);
  }
}
