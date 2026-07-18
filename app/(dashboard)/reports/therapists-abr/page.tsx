import ReportsWorkspace from '../../../../components/reports-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function TherapistsAbrReportPage() {
  await requireDashboardPageAccess('reports.therapists_abr.read');
  return <ReportsWorkspace mode="therapists-abr" />;
}
