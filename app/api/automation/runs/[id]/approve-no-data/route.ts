import { NextRequest } from 'next/server';
import { ok, err } from '../../../../../../lib/api/response';
import { requireAuth, requireLocation, requireRole } from '../../../../../../lib/supabase/permissions';
import { getAutomationRun } from '../../../../../../lib/automation/runs';
import { approveNoDataFiles, processAutomationRun } from '../../../../../../lib/automation/pipeline';

export const dynamic = 'force-dynamic';

export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireAuth();
    requireRole(user, ['super_admin']);
    const run = await getAutomationRun(params.id);
    requireLocation(user, run.location_id);
    await approveNoDataFiles(params.id);
    const updated = await processAutomationRun(params.id);
    return ok(updated);
  } catch (error: any) {
    console.error('API POST /api/automation/runs/[id]/approve-no-data Error:', error);
    return err(error);
  }
}
