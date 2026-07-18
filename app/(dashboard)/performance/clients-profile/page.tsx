import CrmWorkspace from '../../../../components/crm-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function PerformanceClientsProfilePage() {
  await requireDashboardPageAccess('analytics.clients_profile.read');
  return <CrmWorkspace mode="clients-profile" />;
}
