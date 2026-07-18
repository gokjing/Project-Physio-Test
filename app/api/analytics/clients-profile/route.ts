import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ValidationError } from '../../../../lib/api/errors';
import { isLocalPreviewMode, isSupabaseNetworkError, shouldUseLocalPreviewData } from '../../../../lib/api/local-preview';
import { err, ok } from '../../../../lib/api/response';
import { getClientProfileReport, localPreviewClientProfileReport } from '../../../../lib/crm/clients-profile';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';

export const dynamic = 'force-dynamic';

const ClientProfileQuerySchema = z.object({
  location_id: z.union([z.string().uuid('Invalid location ID.'), z.literal('all')]).optional(),
  active_window_days: z.coerce.number().int().min(1).max(365).default(15),
  status: z.enum(['active', 'at_risk', 'inactive', 'all']).default('all'),
  search: z.string().trim().max(120, 'Search is too long.').optional(),
  age_group: z.string().trim().max(80).optional(),
  package_type: z.string().trim().max(120).optional(),
  product_type: z.enum(['overall', 'service', 'product']).default('overall'),
  service_category: z.string().trim().max(120).optional(),
  patient_id: z.string().trim().max(80, 'Patient ID is too long.').optional(),
});

export async function GET(request: NextRequest) {
  try {
    const parsed = ClientProfileQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      throw new ValidationError('Invalid clients profile query.', parsed.error.flatten());
    }

    if (shouldUseLocalPreviewData()) {
      return ok(localPreviewClientProfileReport(parsed.data));
    }

    const user = await requireAuth();
    await requireFunctionPermission(user, 'analytics.clients_profile.read');

    return ok(await getClientProfileReport(user, parsed.data));
  } catch (error: any) {
    if (isLocalPreviewMode() && isSupabaseNetworkError(error)) {
      const parsed = ClientProfileQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
      return ok(localPreviewClientProfileReport(parsed.success ? parsed.data : {}));
    }

    return err(error);
  }
}
