import AnalyticsWorkspace from '../../../../components/analytics-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function AnalyticsOverviewPage() {
  await requireDashboardPageAccess('analytics.overview.read');
  return <AnalyticsWorkspace mode="overview" />;
}
