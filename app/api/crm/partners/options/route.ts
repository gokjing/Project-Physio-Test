import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';
import { listPartnerOptions } from '../../../../../lib/crm/partners';
import { ok, err } from '../../../../../lib/api/response';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.read');
    const options = await listPartnerOptions(user.location_id, user);
    return ok(options);
  } catch (error: any) {
    return err(error);
  }
}
