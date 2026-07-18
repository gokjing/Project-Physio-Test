import AutomationSettingsPanel from '../../../../components/automation-settings';
import { requireSuperAdminPageAccess } from '../../../../lib/supabase/page-access';

export default async function AdminAutomationPage() {
  await requireSuperAdminPageAccess();
  return <AutomationSettingsPanel />;
}
