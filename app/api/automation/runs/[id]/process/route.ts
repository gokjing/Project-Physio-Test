import { NextRequest } from 'next/server';
import { revalidateTag } from 'next/cache';
import { ok, err } from '../../../../../../lib/api/response';
import { requireAutomationToken } from '../../../../../../lib/automation/auth';
import { processAutomationRun } from '../../../../../../lib/automation/pipeline';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAutomationToken(request);
    const result = await processAutomationRun(params.id);
    revalidateTag('analytics');
    return ok(result);
  } catch (error: any) {
    console.error('API POST /api/automation/runs/[id]/process Error:', error);
    return err(error);
  }
}
