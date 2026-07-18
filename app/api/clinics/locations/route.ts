import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { isLocalPreviewMode, isSupabaseNetworkError, PREVIEW_LOCATION_ID, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { getClinicNetworkOverview, listVisibleLocations } from '../../../../lib/clinics/bookings';
import { requireAnyFunctionPermission, requireAuth } from '../../../../lib/supabase/permissions';
import { ClinicNetworkQuerySchema } from '../../../../lib/validations/clinics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const isLight = request.nextUrl.searchParams.get('light') === 'true';

    if (shouldUseLocalPreviewData()) {
      if (isLight) {
        return ok({ locations: localPreviewLocations({}).locations });
      }
      const parsed = ClinicNetworkQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
      const dateRange = parsed.success ? parsed.data : { from: '2026-01-01', to: '2026-05-27' };

      return ok(localPreviewLocations(dateRange));
    }

    const user = await requireAuth();
    await requireAnyFunctionPermission(user, [
      'operations.appointments.read',
      'operations.daily.read',
      'operations.channeling.read',
      'analytics.overview.read',
      'analytics.daily.read',
      'analytics.therapists.read',
      'analytics.insights.read',
      'analytics.clients_profile.read',
      'hr.abr.read',
      'hr.employees.read',
      'reports.pdf_export.read',
    ]);

    if (isLight) {
      const locations = await listVisibleLocations(user);
      return ok({ locations });
    }

    const parsed = ClinicNetworkQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));

    if (!parsed.success) {
      throw new ValidationError('Invalid clinic date range.', parsed.error.flatten());
    }

    return ok(await getClinicNetworkOverview(user, parsed.data));
  } catch (error: any) {
    const isLight = request.nextUrl.searchParams.get('light') === 'true';
    if (isLocalPreviewMode() && isSupabaseNetworkError(error)) {
      if (isLight) {
        return ok({ locations: localPreviewLocations({}).locations });
      }
      const parsed = ClinicNetworkQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
      const dateRange = parsed.success ? parsed.data : { from: '2026-01-01', to: '2026-05-27' };

      return ok(localPreviewLocations(dateRange));
    }

    return err(error);
  }
}

function localPreviewLocations(dateRange: unknown) {
  return {
    date_range: dateRange,
    locations: [{
      id: PREVIEW_LOCATION_ID,
      name: 'Prime Motion Ipoh',
      address: '56, Jalan Kamaruddin Isa, Taman Fair Park, 31400 Ipoh, Perak, Malaysia',
      timezone: 'Asia/Kuala_Lumpur',
      bookings: 0,
      completed: 0,
      cancelled: 0,
      no_show: 0,
      therapist_count: 0,
      capacity_slots: 0,
      available_slots: 0,
      booking_pressure_rate: 0,
      completed_utilization_rate: 0,
    }],
  };
}
