import { NextRequest } from 'next/server';
import { ok, err } from '../../../../../../lib/api/response';
import { requireAutomationToken } from '../../../../../../lib/automation/auth';
import { updateAutomationRun } from '../../../../../../lib/automation/runs';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAutomationToken(request);
    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === 'string' && body.message.trim()
      ? body.message.trim()
      : 'Automation worker failed.';

    const updated = await updateAutomationRun(params.id, {
      status: 'failed',
      finished_at: new Date().toISOString(),
      error_summary: {
        message,
        source: 'python_worker',
      },
    });

    return ok(updated);
  } catch (error: any) {
    console.error('API POST /api/automation/runs/[id]/fail Error:', error);
    return err(error);
  }
}
