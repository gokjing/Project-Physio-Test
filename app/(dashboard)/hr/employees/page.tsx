import HrWorkspace from '../../../../components/hr-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function EmployeeInformationPage() {
  await requireDashboardPageAccess('hr.employees.read');
  return <HrWorkspace />;
}
