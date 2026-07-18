import CrmWorkspace from '../../../../components/crm-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function PipelinePage() {
  await requireDashboardPageAccess('crm.pipeline.read');
  return <CrmWorkspace mode="pipeline" />;
}
