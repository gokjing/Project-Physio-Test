import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { getClinicUtilization } from '../../../../lib/clinics/utilization';
import { requireAnyFunctionPermission, requireAuth, requireLocation } from '../../../../lib/supabase/permissions';
import { ClinicUtilizationQuerySchema } from '../../../../lib/validations/clinics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['operations.appointments.read', 'operations.channeling.read']);
    const parsed = ClinicUtilizationQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));

    if (!parsed.success) {
      throw new ValidationError('Invalid clinic utilization query.', parsed.error.flatten());
    }

    let locationId = parsed.data.location_id || user.location_id;
    if (locationId === 'all' && user.role !== 'super_admin') {
      locationId = user.location_id;
    }
    if (!locationId) throw new ValidationError('location_id is required for clinic utilization.');
    requireLocation(user, locationId);

    return ok(await getClinicUtilization(user, locationId, parsed.data, parsed.data.therapist_id));
  } catch (error: any) {
    return err(error);
  }
}
