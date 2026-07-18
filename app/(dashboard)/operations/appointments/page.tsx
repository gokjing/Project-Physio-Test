import ClinicsWorkspace from '../../../../components/clinics-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function OperationsAppointmentsPage() {
  await requireDashboardPageAccess('operations.appointments.read');
  return <ClinicsWorkspace />;
}
