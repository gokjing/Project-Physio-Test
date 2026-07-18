import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { cachedAnalytics } from '../../../../lib/api/cache';
import { canUseLocalPreviewFallback, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { getPerformanceOverview } from '../../../../lib/analytics/performance-overview';
import { localPreviewPerformanceOverview } from '../../../../lib/analytics/local-preview-data';
import { getYTDRange, toIsoDate } from '../../../../lib/analytics/helpers';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { PerformanceQuerySchema } from '../../../../lib/validations/analytics';

export const dynamic = 'force-dynamic';
const OVERVIEW_RULE_VERSION = 'service-type-mix-v2';


function parseQuery(request: NextRequest) {
  const result = PerformanceQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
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

  try {
    const query = parseQuery(request);
    const today = toIsoDate(new Date());
    const defaultRange = getYTDRange(query.to || today);
    const dateRange = {
      from: query.from || defaultRange.from,
      to: query.to || defaultRange.to,
    };
    previewDateRange = dateRange;
    previewProductType = query.product_type;
    previewServiceType = query.service_type || null;
    previewServiceCategory = query.service_category || null;

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewPerformanceOverview({
        dateRange,
        productType: query.product_type,
        serviceType: query.service_type || null,
        serviceCategory: query.service_category || null,
      }));
    }

    const user = await requireAuth();
    await requireFunctionPermission(user, 'analytics.overview.read');
    let locationId = user.role === 'super_admin' ? query.location_id || user.location_id : user.location_id;

    if (query.location_id === 'all' && user.role === 'super_admin') {
      locationId = 'all';
    }

    if (!locationId) {
      throw new ValidationError('location_id is required for analytics scope.');
    }

    const data = await cachedAnalytics(
      [
        'performance-overview',
        OVERVIEW_RULE_VERSION,
        locationId,
        dateRange.from,
        dateRange.to,
        query.product_type,
        query.service_type || null,
        query.service_category || null,
      ],
      () => getPerformanceOverview(locationId, dateRange, {
        productType: query.product_type,
        serviceType: query.service_type || null,
        serviceCategory: query.service_category || null,
      })
    );

    return ok(data);
  } catch (error: any) {
    if (canUseLocalPreviewFallback(error)) {
      return ok(localPreviewPerformanceOverview({
        dateRange: previewDateRange,
        productType: previewProductType,
        serviceType: previewServiceType,
        serviceCategory: previewServiceCategory,
      }));
    }

    console.error('API /api/analytics/performance-overview Error:', error);
    return err(error);
  }
}
