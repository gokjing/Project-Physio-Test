import DailyUpdatePdfWorkspace from '../../../../components/daily-update-pdf-workspace';
import { requireDashboardPageAccess } from '../../../../lib/supabase/page-access';

export default async function PdfExportReportPage() {
  await requireDashboardPageAccess('reports.pdf_export.read');
  return <DailyUpdatePdfWorkspace />;
}
