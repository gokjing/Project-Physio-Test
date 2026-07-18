import OperationsChannelingWorkspace from '../../../../components/operations-channeling-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function OperationsChannelingPage() {
  await requireDashboardPageAccess('operations.channeling.read');
  return <OperationsChannelingWorkspace />;
}
