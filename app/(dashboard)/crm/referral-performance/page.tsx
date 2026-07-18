import CrmWorkspace from '../../../../components/crm-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function ReferralPerformancePage() {
  await requireDashboardPageAccess('crm.referral_performance.read');
  return <CrmWorkspace mode="referral-performance" />;
}
