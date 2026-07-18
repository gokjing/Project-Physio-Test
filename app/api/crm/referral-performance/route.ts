import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { getReferralPerformanceReport } from '../../../../lib/crm/reports';
import { ok, err } from '../../../../lib/api/response';

export async function GET(_request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.referral_performance.read');
    const report = await getReferralPerformanceReport(user.location_id, user);
    return ok(report);
  } catch (error: any) {
    return err(error);
  }
}
