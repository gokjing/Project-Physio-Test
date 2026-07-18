import { NextRequest } from 'next/server';
import { requireAnyFunctionPermission, requireAuth } from '../../../../lib/supabase/permissions';
import { createAdminClient } from '../../../../lib/supabase/server';
import { paginated, err } from '../../../../lib/api/response';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['admin.import.read', 'import.logs.read']);
    
    // 2. Parse pagination query parameters
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit') || '10', 10)));
    const offset = (page - 1) * limit;
    
    const supabase = createAdminClient();
    
    // 3. Construct query with location scope filters
    let query = supabase
      .from('import_logs')
      .select('*, user_profiles(full_name)', { count: 'exact' });
      
    if (user.role !== 'super_admin') {
      // Normal users are restricted to their own location
      query = query.eq('location_id', user.location_id);
    } else {
      // Super admins can optionally filter by a specific location
      const filterLocationId = searchParams.get('location_id');
      if (filterLocationId) {
        query = query.eq('location_id', filterLocationId);
      }
    }
    
    // 4. Retrieve paginated import logs
    const { data: logs, count, error: fetchError } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
      
    if (fetchError) {
      throw fetchError;
    }
    
    return paginated(logs || [], count || 0, page, limit);
  } catch (error: any) {
    console.error('API /api/import/logs Error:', error);
    return err(error);
  }
}
