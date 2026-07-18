import { NextRequest } from 'next/server';
import { requireAnyFunctionPermission, requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { getMappings, createMapping, applyMappings } from '../../../../lib/import/mapping';
import { CreateMappingSchema } from '../../../../lib/validations/mapping';
import { ok, created, err } from '../../../../lib/api/response';
import { NotFoundError, ValidationError } from '../../../../lib/api/errors';
import { createAdminClient } from '../../../../lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['admin.import.read', 'import.mapping.read']);
    
    // 2. Parse query parameters
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') as 'therapist' | 'service' | 'partner' | 'contact' | null;
    
    if (!type || !['therapist', 'service', 'partner', 'contact'].includes(type)) {
      throw new ValidationError('type is a required query parameter and must be therapist, service, partner, or contact.');
    }
    
    // 3. Retrieve mappings
    const mappings = await getMappings(user.location_id, type);
    
    return ok(mappings);
  } catch (error: any) {
    console.error('API GET /api/import/mapping Error:', error);
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    await requireFunctionPermission(user, 'import.mapping.write');
    
    // 2. Parse body
    const body = await request.json();
    
    // 3. Validate mapping payload
    const parsed = CreateMappingSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid mapping payload.', parsed.error.format());
    }
    
    // 4. Optionally follow a selected import run's location for super-admin mapping work.
    const importLogId = request.nextUrl.searchParams.get('import_log_id') || body.import_log_id;
    let locationId = user.location_id;
    if (importLogId && user.role === 'super_admin') {
      const supabase = createAdminClient();
      const { data: importLog, error: importLogError } = await supabase
        .from('import_logs')
        .select('location_id')
        .eq('id', importLogId)
        .maybeSingle();

      if (importLogError) throw importLogError;
      if (!importLog) throw new NotFoundError('Import log session not found.');
      locationId = importLog.location_id;
    }

    // 5. Create/update mapping scoped to location.
    const mapping = await createMapping(locationId, parsed.data);

    // 6. Trigger auto-revalidation when a selected import run is provided.
    let validationSummary = null;
    
    if (importLogId) {
      validationSummary = await applyMappings(locationId, importLogId);
    }
    
    return created({
      mapping,
      validation_summary: validationSummary
    });
  } catch (error: any) {
    console.error('API POST /api/import/mapping Error:', error);
    return err(error);
  }
}
