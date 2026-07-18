import ReportsWorkspace from '../../../../components/reports-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function PartnersCommissionsReportPage() {
  await requireDashboardPageAccess('reports.partners_commissions.read');
  return <ReportsWorkspace mode="partners-commissions" />;
}
