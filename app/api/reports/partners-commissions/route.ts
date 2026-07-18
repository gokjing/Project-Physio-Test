import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { getPartnerCommissionsReport } from '../../../../lib/reports/report-data';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { ReportQuerySchema } from '../../../../lib/validations/reports';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'reports.partners_commissions.read');

    const parsed = ReportQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid report query.', parsed.error.flatten());
    }

    return ok(await getPartnerCommissionsReport(user, parsed.data));
  } catch (error: any) {
    return err(error);
  }
}
