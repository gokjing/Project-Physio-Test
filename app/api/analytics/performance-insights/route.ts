import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { cachedAnalytics } from '../../../../lib/api/cache';
import { canUseLocalPreviewFallback, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { getPerformanceInsights } from '../../../../lib/analytics/performance-insights';
import { localPreviewPerformanceInsights } from '../../../../lib/analytics/local-preview-data';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { PerformanceInsightsQuerySchema } from '../../../../lib/validations/analytics';

export const dynamic = 'force-dynamic';
const INSIGHTS_RULE_VERSION = 'service-bi-v2';

function parseQuery(request: NextRequest) {
  const result = PerformanceInsightsQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!result.success) {
    throw new ValidationError('Invalid analytics query.', result.error.flatten());
  }
  return result.data;
}

export async function GET(request: NextRequest) {
  let previewDateRange;
  let previewSourceCategory: string | null = null;
  let previewSourceDetail: string | null = null;
  let previewServiceCategory: string | null = null;

  try {
    const query = parseQuery(request);
    previewDateRange = { from: query.from, to: query.to };
    previewSourceCategory = query.source_category || null;
    previewSourceDetail = query.source_detail || null;
    previewServiceCategory = query.service_category || null;

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewPerformanceInsights({
        dateRange: previewDateRange,
        sourceCategory: previewSourceCategory,
        sourceDetail: previewSourceDetail,
        serviceCategory: previewServiceCategory,
      }));
    }

    const user = await requireAuth();
    await requireFunctionPermission(user, 'analytics.insights.read');
    let locationId = user.role === 'super_admin' ? query.location_id || user.location_id : user.location_id;

    if (query.location_id === 'all' && user.role === 'super_admin') {
      locationId = 'all';
    }

    if (!locationId) {
      throw new ValidationError('location_id is required for analytics scope.');
    }

    const data = await cachedAnalytics(
      [
        'performance-insights',
        INSIGHTS_RULE_VERSION,
        locationId,
        query.from,
        query.to,
        query.source_category || null,
        query.source_detail || null,
        query.service_category || null,
      ],
      () => getPerformanceInsights(locationId, { from: query.from, to: query.to }, {
        sourceCategory: query.source_category || null,
        sourceDetail: query.source_detail || null,
        serviceCategory: query.service_category || null,
      })
    );

    return ok(data);
  } catch (error: any) {
    if (canUseLocalPreviewFallback(error)) {
      return ok(localPreviewPerformanceInsights({
        dateRange: previewDateRange,
        sourceCategory: previewSourceCategory,
        sourceDetail: previewSourceDetail,
        serviceCategory: previewServiceCategory,
      }));
    }

    console.error('API /api/analytics/performance-insights Error:', error);
    return err(error);
  }
}
