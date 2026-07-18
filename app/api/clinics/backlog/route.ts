import { NextRequest } from 'next/server';
import { err, ok } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';
import { isLocalPreviewMode, isSupabaseNetworkError, PREVIEW_LOCATION_ID, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { getClinicBacklog } from '../../../../lib/clinics/backlog';
import { requireAuth, requireFunctionPermission, requireLocation } from '../../../../lib/supabase/permissions';
import { ClinicBacklogQuerySchema } from '../../../../lib/validations/clinics';
import { ClinicBacklog } from '../../../../types/clinics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const parsed = ClinicBacklogQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid clinic backlog query.', parsed.error.flatten());
    }

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewBacklog(parsed.data.q));
    }

    const user = await requireAuth();
    await requireFunctionPermission(user, 'operations.backlog.read');

    let locationId = parsed.data.location_id;
    if (!locationId) {
      locationId = user.role === 'super_admin' ? 'all' : user.location_id;
    }
    if (locationId === 'all' && user.role !== 'super_admin') {
      locationId = user.location_id;
    }
    if (!locationId) {
      throw new ValidationError('location_id is required for clinic backlog.');
    }
    if (locationId !== 'all') {
      requireLocation(user, locationId);
    }

    return ok(await getClinicBacklog(user, {
      ...parsed.data,
      location_id: locationId,
    }));
  } catch (error: any) {
    if (isLocalPreviewMode() && isSupabaseNetworkError(error)) {
      const parsed = ClinicBacklogQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
      return ok(localPreviewBacklog(parsed.success ? parsed.data.q : undefined));
    }

    return err(error);
  }
}

function localPreviewBacklog(searchQuery?: string): ClinicBacklog {
  const patients = [{
    id: 'preview-patient-1',
    patient_code: 'PREVIEW-001',
    name: 'Preview Client',
    location_id: PREVIEW_LOCATION_ID,
    location_name: 'Prime Motion Ipoh',
    authorized_sessions: 12,
    completed_sessions: 5,
    remaining_sessions: 7,
    last_session_date: '2026-05-27',
    therapists: [{
      therapist_id: 'preview-therapist-1',
      therapist_name: 'Preview Therapist',
      role: 'Therapist',
      completed_sessions: 5,
      last_session_date: '2026-05-27',
    }],
  }];
  const search = (searchQuery || '').trim().toLowerCase();

  return {
    locations: [{
      id: PREVIEW_LOCATION_ID,
      name: 'Prime Motion Ipoh',
      address: '56, Jalan Kamaruddin Isa, Taman Fair Park, 31400 Ipoh, Perak, Malaysia',
      timezone: 'Asia/Kuala_Lumpur',
      remaining_sessions: 7,
      active_patients: 1,
      average_remaining_sessions: 7,
      backlog_level: 'medium',
    }],
    patients: search
      ? patients.filter(patient => (
        patient.name.toLowerCase().includes(search) ||
        patient.patient_code.toLowerCase().includes(search)
      ))
      : patients,
  };
}
