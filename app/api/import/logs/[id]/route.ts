import { NextRequest } from 'next/server';
import { deleteImportSession } from '../../../../../lib/import/delete';
import { err, ok } from '../../../../../lib/api/response';
import { NotFoundError, ValidationError } from '../../../../../lib/api/errors';
import { createAdminClient } from '../../../../../lib/supabase/server';
import { requireAuth, requireFunctionPermission, requireLocation } from '../../../../../lib/supabase/permissions';

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'import.delete');

    if (!params.id) {
      throw new ValidationError('Import log id is required.');
    }

    const supabase = createAdminClient();
    const { data: importLog, error: logError } = await supabase
      .from('import_logs')
      .select('id,location_id,file_name,detected_type')
      .eq('id', params.id)
      .maybeSingle();

    if (logError) {
      throw logError;
    }

    if (!importLog) {
      throw new NotFoundError('Import log session not found.');
    }

    requireLocation(user, importLog.location_id);

    const result = await deleteImportSession(importLog);
    return ok(result);
  } catch (error: any) {
    console.error('API /api/import/logs/[id] DELETE Error:', error);
    return err(error);
  }
}
