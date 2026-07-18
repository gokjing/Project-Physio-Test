import { NextRequest } from 'next/server';
import { ok, err } from '../../../../../lib/api/response';
import { requireAuth, requireLocation, requireRole } from '../../../../../lib/supabase/permissions';
import { getAutomationRun } from '../../../../../lib/automation/runs';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    requireRole(user, ['super_admin']);
    const run = await getAutomationRun(params.id);
    requireLocation(user, run.location_id);
    return ok(run);
  } catch (error: any) {
    console.error('API GET /api/automation/runs/[id] Error:', error);
    return err(error);
  }
}
