import { NextRequest } from 'next/server';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { cachedAnalytics } from '../../../../lib/api/cache';
import { getTherapistPerformance, getTherapistPerformanceDashboard } from '../../../../lib/analytics/therapist-performance';
import { requireAnyFunctionPermission, requireAuth } from '../../../../lib/supabase/permissions';
import { TherapistQuerySchema } from '../../../../lib/validations/analytics';

export const dynamic = 'force-dynamic';
const THERAPIST_RULE_VERSION = 'invoice-item-practitioner-revenue-v2';
const THERAPIST_DASHBOARD_RULE_VERSION = 'monthly-location-dashboard-v1';


function parseQuery(request: NextRequest) {
  const result = TherapistQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!result.success) {
    throw new ValidationError('Invalid analytics query.', result.error.flatten());
  }
  return result.data;
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['analytics.therapists.read', 'hr.abr.read']);
    const query = parseQuery(request);
    let locationId = user.role === 'super_admin' ? query.location_id || user.location_id : user.location_id;

    if (query.location_id === 'all' && user.role === 'super_admin') {
      locationId = 'all';
    }

    if (!locationId) {
      throw new ValidationError('location_id is required for analytics scope.');
    }

    if (query.view === 'dashboard') {
      const data = await cachedAnalytics(
        [
          'therapist-performance-dashboard',
          THERAPIST_DASHBOARD_RULE_VERSION,
          locationId,
          query.from,
          query.to,
          query.therapist_id || null,
        ],
        () => getTherapistPerformanceDashboard(locationId, { from: query.from, to: query.to }, query.therapist_id)
      );
      return ok(data);
    }

    const data = await cachedAnalytics(
      [
        'therapist-performance',
        THERAPIST_RULE_VERSION,
        locationId,
        query.from,
        query.to,
        query.therapist_id || null,
      ],
      () => getTherapistPerformance(locationId, { from: query.from, to: query.to }, query.therapist_id)
    );
    return ok(data);
  } catch (error: any) {
    console.error('API /api/analytics/therapist-performance Error:', error);
    return err(error);
  }
}
