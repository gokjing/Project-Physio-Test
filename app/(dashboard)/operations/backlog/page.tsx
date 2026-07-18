import BacklogWorkspace from '../../../../components/backlog-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function BacklogPage() {
  await requireDashboardPageAccess('operations.backlog.read');
  return <BacklogWorkspace />;
}
