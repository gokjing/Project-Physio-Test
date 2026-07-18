import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { getClinicBookings } from '../../../../lib/clinics/bookings';
import { requireAuth, requireFunctionPermission, requireLocation } from '../../../../lib/supabase/permissions';
import { ClinicBookingsQuerySchema } from '../../../../lib/validations/clinics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'operations.appointments.read');
    const parsed = ClinicBookingsQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));

    if (!parsed.success) {
      throw new ValidationError('Invalid clinic booking query.', parsed.error.flatten());
    }

    let locationId = parsed.data.location_id || user.location_id;
    if (locationId === 'all' && user.role !== 'super_admin') {
      locationId = user.location_id;
    }
    if (!locationId) throw new ValidationError('location_id is required for clinic bookings.');
    requireLocation(user, locationId);

    return ok(await getClinicBookings(user, locationId, parsed.data, parsed.data.granularity));
  } catch (error: any) {
    return err(error);
  }
}
