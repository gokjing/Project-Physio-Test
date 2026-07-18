import { NextRequest } from 'next/server';
import { created, err, paginated } from '../../../../lib/api/response';
import { requireAuth, requireLocation, requireRole } from '../../../../lib/supabase/permissions';
import { requireAutomationToken } from '../../../../lib/automation/auth';
import { CreateAutomationRunSchema } from '../../../../lib/validations/automation';
import { createAutomationRun, listAutomationRuns } from '../../../../lib/automation/runs';
import { resolveAutomationLocation } from '../../../../lib/automation/settings';
import { ValidationError } from '../../../../lib/api/errors';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    requireRole(user, ['super_admin']);
    const locationId = await resolveAutomationLocation(user, request.nextUrl.searchParams.get('location_id'));
    requireLocation(user, locationId);

    const page = Math.max(1, parseInt(request.nextUrl.searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(50, parseInt(request.nextUrl.searchParams.get('limit') || '10', 10)));
    const runDate = request.nextUrl.searchParams.get('run_date');
    const result = await listAutomationRuns(locationId, page, limit, runDate);
    return paginated(result.data, result.count, result.page, result.limit);
  } catch (error: any) {
    console.error('API GET /api/automation/runs Error:', error);
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAutomationToken(request);
    const body = await request.json();
    const parsed = CreateAutomationRunSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid automation run payload.', parsed.error.format());
    }
    if (!parsed.data.location_id) {
      throw new ValidationError('location_id is required for worker-created automation runs.');
    }

    const run = await createAutomationRun(
      parsed.data.location_id,
      parsed.data.run_date,
      parsed.data.triggered_by,
      parsed.data.force
    );

    return created(run);
  } catch (error: any) {
    console.error('API POST /api/automation/runs Error:', error);
    return err(error);
  }
}
