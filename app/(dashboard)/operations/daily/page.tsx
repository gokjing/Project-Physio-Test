import OperationsDailyWorkspace from '../../../../components/operations-daily-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function OperationsDailyPage() {
  await requireDashboardPageAccess('operations.daily.read');
  return <OperationsDailyWorkspace />;
}
