import AdminWorkspace from '../../../../components/admin-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function AdminAuditPage() {
  await requireDashboardPageAccess('audit.logs.read');
  return <AdminWorkspace mode="audit" />;
}
