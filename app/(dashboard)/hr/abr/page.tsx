import HrAbrWorkspace from '../../../../components/hr-abr-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function HrAbrPage() {
  await requireDashboardPageAccess('hr.abr.read');
  return <HrAbrWorkspace />;
}
