import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { listPartnerPipeline } from '../../../../lib/crm/pipeline';
import { ok, err } from '../../../../lib/api/response';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.pipeline.read');
    const result = await listPartnerPipeline(user.location_id, user);
    return ok(result);
  } catch (error: any) {
    return err(error);
  }
}
