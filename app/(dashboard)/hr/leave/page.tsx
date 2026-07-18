import HrLeaveWorkspace from '../../../../components/hr-leave-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function LeaveManagementPage() {
  await requireDashboardPageAccess('hr.leave.read');
  return <HrLeaveWorkspace />;
}
