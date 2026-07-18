import AnalyticsWorkspace from '../../../../components/analytics-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function PractitionerAnalyticsPage() {
  await requireDashboardPageAccess('analytics.therapists.read');
  return <AnalyticsWorkspace mode="therapists" />;
}
