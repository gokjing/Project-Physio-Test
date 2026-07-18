import { NextRequest } from 'next/server';
import { z } from 'zod';
import { err, ok } from '../../../../lib/api/response';
import { PREVIEW_LOCATION_ID, isLocalPreviewMode, isSupabaseNetworkError, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { ValidationError } from '../../../../lib/api/errors';
import { getOperationsPackageBacklog } from '../../../../lib/operations/package-backlog';
import { requireAuth, requireFunctionPermission, requireLocation } from '../../../../lib/supabase/permissions';
import { OperationsPackageBacklog } from '../../../../types/clinics';

export const dynamic = 'force-dynamic';

const OperationsBacklogQuerySchema = z.object({
  available_only: z
    .string()
    .optional()
    .transform(value => value !== 'false'),
  location_id: z.union([z.string().uuid('Invalid location ID.'), z.literal('all')]).optional(),
  practitioner: z.string().trim().max(160).optional(),
  q: z.string().trim().max(160).optional(),
  service_category: z.string().trim().max(160).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const parsed = OperationsBacklogQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid operations backlog query.', parsed.error.flatten());
    }

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewBacklog(parsed.data));
    }

    const user = await requireAuth();
    await requireFunctionPermission(user, 'operations.backlog.read');

    const locationId = parsed.data.location_id || (user.role === 'super_admin' ? 'all' : user.location_id);
    if (!locationId) {
      throw new ValidationError('location_id is required for operations backlog.');
    }
    if (locationId !== 'all') {
      requireLocation(user, locationId);
    }

    return ok(await getOperationsPackageBacklog(user, {
      ...parsed.data,
      location_id: locationId,
    }));
  } catch (error: any) {
    if (isLocalPreviewMode() && isSupabaseNetworkError(error)) {
      const parsed = OperationsBacklogQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
      return ok(localPreviewBacklog(parsed.success ? parsed.data : { available_only: true }));
    }

    return err(error);
  }
}

function localPreviewBacklog(query: z.infer<typeof OperationsBacklogQuerySchema>): OperationsPackageBacklog {
  const rows = [
    {
      appointment_date: '2026-06-15T02:30:00+00:00',
      business: 'Healing Care Plt',
      expired: false,
      invoice_id_raw: '705676',
      invoice_number: '#PMP-0001098',
      location_id: PREVIEW_LOCATION_ID,
      location_name: 'Prime Motion Ipoh',
      package_name: 'Standard Package (New) 12+1 session',
      package_usage: '(0002) Standard physiotherapy(13 usage)',
      package_usage_id: '71082',
      patient_code: '994953',
      patient_full_name: 'MR LOGA MANIVANNAN',
      practitioner: 'Shalini Naga Rathnam',
      practitioner_position: 'Physiotherapist',
      purchased_at: '2026-06-15T03:54:58+00:00',
      service_category: 'Standard physiotherapy',
      sessions_available: 12,
      sessions_total: 13,
      sessions_used: 1,
      renewal_follow_up: false,
    },
    {
      appointment_date: '2026-06-12T06:00:00+00:00',
      business: 'Healing Care Plt',
      expired: false,
      invoice_id_raw: '702116',
      invoice_number: '#PMP-0001096',
      location_id: PREVIEW_LOCATION_ID,
      location_name: 'Prime Motion Ipoh',
      package_name: 'New Standard Package (6 sessions)',
      package_usage: '(0002) Standard physiotherapy(6 usage)',
      package_usage_id: '70795',
      patient_code: '994529',
      patient_full_name: 'DHEVEEHA A/P APPASWAMY',
      practitioner: 'Shalini Naga Rathnam',
      practitioner_position: 'Physiotherapist',
      purchased_at: '2026-06-12T07:20:56+00:00',
      service_category: 'Standard physiotherapy',
      sessions_available: 4,
      sessions_total: 6,
      sessions_used: 2,
      renewal_follow_up: false,
    },
  ];

  const filtered = rows.filter(row => {
    if (query.service_category && row.service_category !== query.service_category) return false;
    if (query.practitioner && row.practitioner !== query.practitioner) return false;
    if (query.q) {
      const search = query.q.toLowerCase();
      return [row.patient_full_name, row.patient_code, row.invoice_id_raw, row.invoice_number].join(' ').toLowerCase().includes(search);
    }
    return true;
  });

  return {
    filter_options: {
      locations: [{ label: 'Prime Motion Ipoh', value: PREVIEW_LOCATION_ID }],
      practitioners: [{ label: 'Shalini Naga Rathnam', value: 'Shalini Naga Rathnam' }],
      service_categories: [{ label: 'Standard physiotherapy', value: 'Standard physiotherapy' }],
    },
    rows: filtered,
    summary: {
      clients: new Set(filtered.map(row => row.patient_code)).size,
      package_invoices: filtered.length,
      sessions_available: filtered.reduce((sum, row) => sum + row.sessions_available, 0),
      sessions_used: filtered.reduce((sum, row) => sum + row.sessions_used, 0),
    },
  };
}
