import AdminWorkspace from '../../../../components/admin-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function AdminUsersPage() {
  await requireDashboardPageAccess('admin.users.read');
  return <AdminWorkspace mode="users" />;
}
