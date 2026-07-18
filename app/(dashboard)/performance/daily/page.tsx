import AnalyticsWorkspace from '../../../../components/analytics-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function DailyAnalyticsPage() {
  await requireDashboardPageAccess('analytics.daily.read');
  return <AnalyticsWorkspace mode="daily" />;
}
