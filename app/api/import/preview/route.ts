import { NextRequest } from 'next/server';
import { requireAnyFunctionPermission, requireAuth, requireLocation } from '../../../../lib/supabase/permissions';
import { createAdminClient } from '../../../../lib/supabase/server';
import { paginated, err } from '../../../../lib/api/response';
import { ValidationError, NotFoundError } from '../../../../lib/api/errors';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['admin.import.read', 'import.preview']);
    
    // 2. Parse query parameters
    const { searchParams } = new URL(request.url);
    const importLogId = searchParams.get('import_log_id');
    
    if (!importLogId) {
      throw new ValidationError('import_log_id is a required query parameter.');
    }
    
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit') || '50', 10)));
    const offset = (page - 1) * limit;
    
    // 3. Retrieve import log using Admin Client to bypass temporary RLS while checking manually
    const supabase = createAdminClient();
    const { data: importLog, error: logError } = await supabase
      .from('import_logs')
      .select('*')
      .eq('id', importLogId)
      .single();
      
    if (logError || !importLog) {
      throw new NotFoundError('Import log session not found.');
    }
    
    // 4. Enforce strict multi-tenant location boundary
    requireLocation(user, importLog.location_id);
    
    const detectedType = importLog.detected_type;
    const tableName = `staging_${detectedType}`;
    
    // 5. Count total staging rows
    const { count, error: countError } = await supabase
      .from(tableName)
      .select('*', { count: 'exact', head: true })
      .eq('import_log_id', importLogId);
      
    if (countError) {
      throw countError;
    }
    
    // 6. Fetch paginated staging rows
    const { data: records, error: fetchError } = await supabase
      .from(tableName)
      .select('*')
      .eq('import_log_id', importLogId)
      .order('created_at', { ascending: true })
      .range(offset, offset + limit - 1);
      
    if (fetchError) {
      throw fetchError;
    }
    
    return paginated(records || [], count || 0, page, limit);
  } catch (error: any) {
    console.error('API /api/import/preview Error:', error);
    return err(error);
  }
}
