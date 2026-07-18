import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { canUseLocalPreviewFallback, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { getOperationsDailyOverview } from '../../../../lib/operations/daily-overview';
import { localPreviewOperationsDailyOverview } from '../../../../lib/analytics/local-preview-data';
import { requireAnyFunctionPermission, requireAuth } from '../../../../lib/supabase/permissions';
import { OperationsDailyQuerySchema } from '../../../../lib/validations/analytics';

export const dynamic = 'force-dynamic';

function parseQuery(request: NextRequest) {
  const result = OperationsDailyQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!result.success) {
    throw new ValidationError('Invalid operations daily query.', result.error.flatten());
  }
  return result.data;
}

export async function GET(request: NextRequest) {
  let previewDateRange;
  let previewTherapistId;
  let previewServiceCategory;
  let previewServiceType;

  try {
    const query = parseQuery(request);
    previewDateRange = { from: query.from, to: query.to };
    previewTherapistId = query.therapist_id || null;
    previewServiceCategory = query.service_category || null;
    previewServiceType = query.service_type || null;

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewOperationsDailyOverview({
        dateRange: previewDateRange,
        therapistId: previewTherapistId,
        serviceCategory: previewServiceCategory,
        serviceType: previewServiceType,
      }));
    }

    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['operations.daily.read', 'reports.pdf_export.read']);
    let locationId = user.role === 'super_admin' ? query.location_id || user.location_id : user.location_id;

    if (query.location_id === 'all' && user.role === 'super_admin') {
      locationId = 'all';
    }

    if (!locationId) {
      throw new ValidationError('location_id is required for operations scope.');
    }

    const data = await getOperationsDailyOverview(locationId, { from: query.from, to: query.to }, {
      therapistId: query.therapist_id || null,
      serviceType: query.service_type || null,
      serviceCategory: query.service_category || null,
    });

    return ok(data);
  } catch (error: any) {
    if (canUseLocalPreviewFallback(error)) {
      return ok(localPreviewOperationsDailyOverview({
        dateRange: previewDateRange,
        therapistId: previewTherapistId,
        serviceType: previewServiceType,
        serviceCategory: previewServiceCategory,
      }));
    }

    console.error('API /api/operations/daily-overview Error:', error);
    return err(error);
  }
}
