import { NextRequest } from 'next/server';
import { z } from 'zod';
import { err, ok } from '../../../../../lib/api/response';
import { PREVIEW_LOCATION_ID, isLocalPreviewMode, isSupabaseNetworkError, shouldUseLocalPreviewData } from '../../../../../lib/api/local-preview';
import { ValidationError } from '../../../../../lib/api/errors';
import { getOperationsChannelingBacklog } from '../../../../../lib/operations/channeling-backlog';
import { requireAuth, requireFunctionPermission, requireLocation } from '../../../../../lib/supabase/permissions';
import { OperationsChannelingBacklog } from '../../../../../types/clinics';

export const dynamic = 'force-dynamic';

const OperationsChannelingBacklogQuerySchema = z.object({
  location_id: z.string().uuid('Invalid location ID.').optional(),
});

export async function GET(request: NextRequest) {
  try {
    const parsed = OperationsChannelingBacklogQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid channeling backlog query.', parsed.error.flatten());
    }

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewChannelingBacklog());
    }

    const user = await requireAuth();
    await requireFunctionPermission(user, 'operations.channeling.read');

    const locationId = user.role === 'super_admin'
      ? parsed.data.location_id || user.location_id
      : user.location_id;
    if (!locationId) {
      throw new ValidationError('location_id is required for channeling backlog.');
    }
    requireLocation(user, locationId);

    return ok(await getOperationsChannelingBacklog(user, { location_id: locationId }));
  } catch (error: any) {
    if (isLocalPreviewMode() && isSupabaseNetworkError(error)) {
      return ok(localPreviewChannelingBacklog());
    }

    return err(error);
  }
}

function localPreviewChannelingBacklog(): OperationsChannelingBacklog {
  return {
    filter_options: {
      locations: [{ label: 'Prime Motion Ipoh', value: PREVIEW_LOCATION_ID }],
    },
    latest_import: {
      created_at: '2026-06-17T08:19:40+00:00',
      file_name: 'Package usages-MedicalMet-17062026081940-From01012023-To16062026.csv',
      id: 'preview-package-usages',
      row_count: 398,
    },
    location: {
      id: PREVIEW_LOCATION_ID,
      name: 'Prime Motion Ipoh',
    },
    practitioners: [
      {
        active_clients: 51,
        available_slots: 0,
        center_assigned_backlog: 0,
        is_assignment_candidate: true,
        latest_appointment_date: '2026-06-15T02:30:00+00:00',
        package_invoices: 51,
        practitioner_id: 'preview-shalini',
        practitioner_name: 'Shalini Naga Rathnam',
        practitioner_position: 'Physiotherapist',
        therapist_earned_backlog: 110,
        total_backlog: 110,
      },
      {
        active_clients: 16,
        available_slots: 0,
        center_assigned_backlog: 0,
        is_assignment_candidate: true,
        latest_appointment_date: '2026-06-03T01:40:00+00:00',
        package_invoices: 16,
        practitioner_id: 'preview-eissya',
        practitioner_name: 'Nur Siti Eissya',
        practitioner_position: 'Physiotherapist',
        therapist_earned_backlog: 31,
        total_backlog: 31,
      },
      {
        active_clients: 11,
        available_slots: 0,
        center_assigned_backlog: 0,
        is_assignment_candidate: true,
        latest_appointment_date: '2026-06-04T06:00:00+00:00',
        package_invoices: 11,
        practitioner_id: 'preview-zahirah',
        practitioner_name: 'Zahirah Amran',
        practitioner_position: 'Physiotherapist',
        therapist_earned_backlog: 20,
        total_backlog: 20,
      },
    ],
    unmatched_practitioners: [
      {
        active_clients: 8,
        latest_appointment_date: null,
        package_invoices: 8,
        practitioner: 'Muhammad Izzat',
        therapist_earned_backlog: 16,
      },
      {
        active_clients: 3,
        latest_appointment_date: null,
        package_invoices: 3,
        practitioner: 'Nandhini Krisnan',
        therapist_earned_backlog: 10,
      },
    ],
    summary: {
      active_clients: 90,
      assignment_candidates: 3,
      package_invoices: 91,
      therapist_earned_backlog: 189,
      unmatched_practitioners: 2,
    },
  };
}
