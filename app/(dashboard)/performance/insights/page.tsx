import AnalyticsWorkspace from '../../../../components/analytics-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function PerformanceInsightsPage() {
  await requireDashboardPageAccess('analytics.insights.read');
  return <AnalyticsWorkspace mode="insights" />;
}
