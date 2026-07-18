import { NextRequest } from 'next/server';
import { err, ok } from '../../../../../lib/api/response';
import { cachedAnalytics } from '../../../../../lib/api/cache';
import { ValidationError } from '../../../../../lib/api/errors';
import { listTherapistProfiles } from '../../../../../lib/analytics/therapist-performance';
import { createAdminClient } from '../../../../../lib/supabase/server';
import { requireAnyFunctionPermission, requireAuth } from '../../../../../lib/supabase/permissions';
import { OperationsDailyTherapistsQuerySchema } from '../../../../../lib/validations/analytics';

export const dynamic = 'force-dynamic';
const OPERATIONS_DAILY_THERAPISTS_VERSION = 'v1';

function parseQuery(request: NextRequest) {
  const result = OperationsDailyTherapistsQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!result.success) {
    throw new ValidationError('Invalid daily overview therapists query.', result.error.flatten());
  }
  return result.data;
}

export async function GET(request: NextRequest) {
  try {
    const query = parseQuery(request);
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['operations.daily.read', 'reports.pdf_export.read']);
    let locationId = user.role === 'super_admin' ? query.location_id || user.location_id : user.location_id;

    if (query.location_id === 'all' && user.role === 'super_admin') {
      locationId = 'all';
    }

    if (!locationId) {
      throw new ValidationError('location_id is required for operations scope.');
    }

    const data = await cachedAnalytics(
      [
        'operations-daily-overview-therapists',
        OPERATIONS_DAILY_THERAPISTS_VERSION,
        locationId,
        query.from,
        query.to,
      ],
      async () => {
        const profiles = await listTherapistProfiles(
          createAdminClient(),
          locationId,
          { from: query.from, to: query.to }
        );

        return profiles.map(profile => ({
          label: profile.full_name,
          value: profile.id,
        }));
      }
    );

    return ok(data);
  } catch (error: any) {
    console.error('API /api/operations/daily-overview/therapists Error:', error);
    return err(error);
  }
}
