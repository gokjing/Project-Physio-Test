import { NextRequest } from 'next/server';
import { err, ok } from '../../../../../lib/api/response';
import { NotFoundError, ValidationError } from '../../../../../lib/api/errors';
import { getMappingOptions, MappingType } from '../../../../../lib/import/mapping';
import { requireAnyFunctionPermission, requireAuth, requireLocation } from '../../../../../lib/supabase/permissions';
import { createAdminClient } from '../../../../../lib/supabase/server';

const mappingTypes: MappingType[] = ['therapist', 'service', 'partner', 'contact'];

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireAnyFunctionPermission(user, ['admin.import.read', 'import.mapping.read']);

    const type = request.nextUrl.searchParams.get('type') as MappingType | null;
    if (!type || !mappingTypes.includes(type)) {
      throw new ValidationError('type must be therapist, service, partner, or contact.');
    }

    let locationId = user.location_id;
    const importLogId = request.nextUrl.searchParams.get('import_log_id');
    if (importLogId) {
      const supabase = createAdminClient();
      const { data: importLog, error: importLogError } = await supabase
        .from('import_logs')
        .select('location_id')
        .eq('id', importLogId)
        .maybeSingle();

      if (importLogError) throw importLogError;
      if (!importLog) throw new NotFoundError('Import log session not found.');
      requireLocation(user, importLog.location_id);
      locationId = importLog.location_id;
    }

    return ok(await getMappingOptions(locationId, type));
  } catch (error: any) {
    return err(error);
  }
}
