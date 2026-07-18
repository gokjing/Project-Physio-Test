import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { getTherapistsAbrReport } from '../../../../lib/reports/report-data';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { ReportQuerySchema } from '../../../../lib/validations/reports';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'reports.therapists_abr.read');

    const parsed = ReportQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid report query.', parsed.error.flatten());
    }

    return ok(await getTherapistsAbrReport(user, parsed.data));
  } catch (error: any) {
    return err(error);
  }
}
