import CrmWorkspace from '../../../../components/crm-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function PartnersHubPage() {
  await requireDashboardPageAccess('crm.partners.read');
  return <CrmWorkspace mode="partners-hub" />;
}
