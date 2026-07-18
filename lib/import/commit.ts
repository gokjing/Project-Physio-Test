import { createAdminClient } from '../supabase/server';

/**
 * Commits a validated ERP import session to the production database via RPC call.
 */
export async function commitImportSession(importLogId: string): Promise<void> {
  const supabase = createAdminClient();
  
  const { error } = await supabase.rpc('commit_import', {
    p_import_log_id: importLogId,
  });
  
  if (error) {
    console.error('RPC commit_import Error:', error);
    throw new Error(`Commit transaction failed: ${error.message}`);
  }
}
