import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { requireAutomationToken } from '../../../../lib/automation/auth';
import { getAutomationSettings } from '../../../../lib/automation/settings';
import { decryptSecret } from '../../../../lib/automation/crypto';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    requireAutomationToken(request);
    const locationId = request.nextUrl.searchParams.get('location_id');
    if (!locationId) {
      throw new ValidationError('location_id is required.');
    }

    const settings = await getAutomationSettings(locationId, true);
    return ok({
      ...settings,
      erp_password: decryptSecret(settings.erp_password_encrypted || null),
      erp_password_encrypted: undefined,
    });
  } catch (error: any) {
    console.error('API GET /api/automation/worker-config Error:', error);
    return err(error);
  }
}
