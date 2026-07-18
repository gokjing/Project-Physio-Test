import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import {
  getPipelineReport,
  getPartnerActivityReport,
  getContactCoverageReport,
  getTaskCompletionReport,
  getReferralPerformanceReport,
} from '../../../../lib/crm/reports';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.reports.read');
    
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');

    if (!type) {
      throw new ValidationError("Missing report 'type' query parameter.");
    }

    let reportData;
    switch (type) {
      case 'pipeline':
        reportData = await getPipelineReport(user.location_id, user);
        break;
      case 'partner_activity':
      case 'partners':
        reportData = await getPartnerActivityReport(user.location_id, user);
        break;
      case 'contact_coverage':
      case 'coverage':
        reportData = await getContactCoverageReport(user.location_id, user);
        break;
      case 'task_completion':
      case 'tasks':
        reportData = await getTaskCompletionReport(user.location_id, user);
        break;
      case 'referral_performance':
      case 'referrals':
        reportData = await getReferralPerformanceReport(user.location_id, user);
        break;
      default:
        throw new ValidationError(
          `Invalid report type: '${type}'. Allowed types are 'pipeline', 'partner_activity', 'partners', 'contact_coverage', 'coverage', 'task_completion', 'tasks', 'referral_performance', 'referrals'.`
        );
    }

    return ok(reportData);
  } catch (error: any) {
    return err(error);
  }
}
