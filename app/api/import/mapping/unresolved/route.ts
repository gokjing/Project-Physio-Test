import { NextRequest } from 'next/server';
import { requireAnyFunctionPermission, requireAuth, requireLocation } from '../../../../../lib/supabase/permissions';
import { createAdminClient } from '../../../../../lib/supabase/server';
import { getUnresolvedMappings } from '../../../../../lib/import/mapping';
import { ok, err } from '../../../../../lib/api/response';
import { ValidationError, NotFoundError } from '../../../../../lib/api/errors';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['admin.import.read', 'import.mapping.read']);
    
    // 2. Parse query parameters
    const { searchParams } = new URL(request.url);
    const importLogId = searchParams.get('import_log_id');
    
    if (!importLogId) {
      throw new ValidationError('import_log_id is a required query parameter.');
    }
    
    // 3. Fetch import log session to check location boundaries
    const supabase = createAdminClient();
    const { data: importLog, error: logError } = await supabase
      .from('import_logs')
      .select('location_id')
      .eq('id', importLogId)
      .single();
      
    if (logError || !importLog) {
      throw new NotFoundError('Import log session not found.');
    }
    
    // 4. Enforce strict multi-tenant boundary checks
    requireLocation(user, importLog.location_id);
    
    // 5. Scan and detect unresolved reference codes
    const result = await getUnresolvedMappings(importLog.location_id, importLogId);
    
    return ok(result);
  } catch (error: any) {
    console.error('API /api/import/mapping/unresolved Error:', error);
    return err(error);
  }
}
