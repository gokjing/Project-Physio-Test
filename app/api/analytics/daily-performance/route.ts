import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { cachedAnalytics } from '../../../../lib/api/cache';
import { canUseLocalPreviewFallback, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { getDailyPerformance } from '../../../../lib/analytics/daily-performance';
import { localPreviewDailyPerformance } from '../../../../lib/analytics/local-preview-data';
import { requireAnyFunctionPermission, requireAuth } from '../../../../lib/supabase/permissions';
import { DailyPerformanceQuerySchema } from '../../../../lib/validations/analytics';

export const dynamic = 'force-dynamic';
const DAILY_RULE_VERSION = 'service-type-mix-v3';

function parseQuery(request: NextRequest) {
  const result = DailyPerformanceQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!result.success) {
    throw new ValidationError('Invalid analytics query.', result.error.flatten());
  }
  return result.data;
}

export async function GET(request: NextRequest) {
  let previewDateRange;
  let previewProductType;
  let previewServiceType;
  let previewServiceCategory: string | null = null;
  let previewTherapistId: string | null = null;

  try {
    const query = parseQuery(request);
    previewDateRange = { from: query.from, to: query.to };
    previewProductType = query.product_type;
    previewServiceType = query.service_type || null;
    previewServiceCategory = query.service_category || null;
    previewTherapistId = query.therapist_id || null;

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewDailyPerformance({
        dateRange: previewDateRange,
        productType: query.product_type,
        serviceType: query.service_type || null,
        serviceCategory: query.service_category || null,
        therapistId: query.therapist_id || null,
      }));
    }

    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['analytics.daily.read', 'reports.pdf_export.read']);
    let locationId = user.role === 'super_admin' ? query.location_id || user.location_id : user.location_id;

    if (query.location_id === 'all' && user.role === 'super_admin') {
      locationId = 'all';
    }

    if (!locationId) {
      throw new ValidationError('location_id is required for analytics scope.');
    }

    const data = await cachedAnalytics(
      [
        'daily-performance',
        DAILY_RULE_VERSION,
        locationId,
        query.from,
        query.to,
        query.product_type,
        query.service_type || null,
        query.service_category || null,
        query.therapist_id || null,
      ],
      () => getDailyPerformance(locationId, { from: query.from, to: query.to }, {
        productType: query.product_type,
        serviceType: query.service_type || null,
        serviceCategory: query.service_category || null,
        therapistId: query.therapist_id || null,
      })
    );

    return ok(data);
  } catch (error: any) {
    if (canUseLocalPreviewFallback(error)) {
      return ok(localPreviewDailyPerformance({
        dateRange: previewDateRange,
        productType: previewProductType,
        serviceType: previewServiceType,
        serviceCategory: previewServiceCategory,
        therapistId: previewTherapistId,
      }));
    }

    console.error('API /api/analytics/daily-performance Error:', error);
    return err(error);
  }
}
