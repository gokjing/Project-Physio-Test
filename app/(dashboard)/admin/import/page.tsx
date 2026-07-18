import ImportWorkspace from '../../../../components/import-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function AdminImportPage() {
  await requireDashboardPageAccess('admin.import.read');
  return <ImportWorkspace />;
}
