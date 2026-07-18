import AccountWorkspace from '../../../components/account-workspace';
import { requireDashboardPageAccess } from '../../../lib/supabase/page-access';

export default async function AccountPage() {
  await requireDashboardPageAccess('account.read');
  return <AccountWorkspace />;
}
