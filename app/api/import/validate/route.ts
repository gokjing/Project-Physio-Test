import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission, requireLocation } from '../../../../lib/supabase/permissions';
import { createAdminClient } from '../../../../lib/supabase/server';
import { validateImportSession } from '../../../../lib/import/validate';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError, NotFoundError } from '../../../../lib/api/errors';

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    await requireFunctionPermission(user, 'import.validate');
    
    // 2. Parse request body
    const body = await request.json();
    const { import_log_id: importLogId } = body;
    
    if (!importLogId) {
      throw new ValidationError('import_log_id is a required field in the request body.');
    }
    
    // 3. Retrieve import log to check location scope
    const supabase = createAdminClient();
    const { data: importLog, error: logError } = await supabase
      .from('import_logs')
      .select('location_id')
      .eq('id', importLogId)
      .single();
      
    if (logError || !importLog) {
      throw new NotFoundError('Import log session not found.');
    }
    
    // 4. Enforce multi-tenant location boundary check
    requireLocation(user, importLog.location_id);
    
    // 5. Execute validation runner
    const summary = await validateImportSession(importLogId);
    
    return ok(summary);
  } catch (error: any) {
    console.error('API /api/import/validate Error:', error);
    return err(error);
  }
}
