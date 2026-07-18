import { NotFoundError } from '../api/errors';
import { createClient } from '../supabase/server';

export interface AuditLogFilters {
  tableName?: string;
  userId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export async function listAuditLogs(locationId: string | null, filters: AuditLogFilters = {}) {
  const supabase = createClient();
  const {
    tableName,
    userId,
    from,
    to,
    page = 1,
    limit = 20,
  } = filters;
  const offset = (page - 1) * limit;

  let query = supabase
    .from('audit_logs')
    .select('*, user_profiles(full_name)', { count: 'exact' });

  if (locationId) {
    query = query.eq('location_id', locationId);
  }

  if (tableName) {
    query = query.eq('table_name', tableName);
  }

  if (userId) {
    query = query.eq('user_id', userId);
  }

  if (from) {
    query = query.gte('created_at', `${from}T00:00:00.000Z`);
  }

  if (to) {
    query = query.lte('created_at', `${to}T23:59:59.999Z`);
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;

  return {
    logs: data || [],
    total: count || 0,
  };
}

export async function getAuditLog(id: string, locationId: string | null) {
  const supabase = createClient();
  let query = supabase
    .from('audit_logs')
    .select('*, user_profiles(full_name)')
    .eq('id', id);

  if (locationId) {
    query = query.eq('location_id', locationId);
  }

  const { data, error } = await query.single();

  if (error || !data) {
    throw new NotFoundError('Audit log not found.');
  }

  return data;
}
