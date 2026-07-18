import ReportsWorkspace from '../../../../components/reports-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function OmCommissionsReportPage() {
  await requireDashboardPageAccess('reports.om_commissions.read');
  return <ReportsWorkspace mode="om-commissions" />;
}
