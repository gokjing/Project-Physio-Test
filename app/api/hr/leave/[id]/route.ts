import { NextRequest } from 'next/server';
import { err, ok } from '../../../../../lib/api/response';
import { ValidationError } from '../../../../../lib/api/errors';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';
import { reviewLeaveRequest, cancelLeaveRequest } from '../../../../../lib/hr/leave';
import { ReviewLeaveRequestSchema } from '../../../../../lib/validations/leave';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const action = body.action; // 'review' or 'cancel'

    if (action === 'review') {
      // Reviewing (approving/rejecting) requires manager/admin permissions
      await requireFunctionPermission(user, 'hr.employees.write');
      
      const parsed = ReviewLeaveRequestSchema.safeParse(body);
      if (!parsed.success) {
        throw new ValidationError('Validation failed.', parsed.error.flatten());
      }
      
      return ok(await reviewLeaveRequest(params.id, user.id, parsed.data));
    } else if (action === 'cancel') {
      // Employees cancel their own pending requests, requiring basic read access
      await requireFunctionPermission(user, 'hr.leave.read');
      return ok(await cancelLeaveRequest(params.id, user.id));
    } else {
      throw new ValidationError('Invalid action. Must be "review" or "cancel".');
    }
  } catch (error: any) {
    return err(error);
  }
}
