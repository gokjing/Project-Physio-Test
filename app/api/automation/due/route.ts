import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { requireAutomationToken } from '../../../../lib/automation/auth';
import { getAutomationDue } from '../../../../lib/automation/runs';
import { ValidationError } from '../../../../lib/api/errors';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    requireAutomationToken(request);
    const locationId = request.nextUrl.searchParams.get('location_id');
    if (!locationId) {
      throw new ValidationError('location_id is required.');
    }

    const due = await getAutomationDue(locationId);
    return ok(due);
  } catch (error: any) {
    console.error('API GET /api/automation/due Error:', error);
    return err(error);
  }
}
