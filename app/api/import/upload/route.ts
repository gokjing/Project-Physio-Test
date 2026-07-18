import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { uploadImportFile } from '../../../../lib/import/upload';
import { ok, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    await requireFunctionPermission(user, 'import.upload');
    
    // 2. Parse FormData
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    
    if (!file) {
      throw new ValidationError('No file was provided in the upload request.');
    }
    
    // 3. Resolve location scope (super_admin can override)
    let locationId = user.location_id;
    if (user.role === 'super_admin') {
      const overrideLocationId = formData.get('location_id') as string || request.nextUrl.searchParams.get('location_id');
      if (overrideLocationId) {
        locationId = overrideLocationId;
      }
    }
    
    if (!locationId) {
      throw new ValidationError('Location scope could not be resolved. Please specify a location_id.');
    }
    
    // 4. Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    // 5. Ingest file
    const result = await uploadImportFile(locationId, user.id, file.name, buffer);
    
    return ok(result);
  } catch (error: any) {
    console.error('API /api/import/upload Error:', error);
    return err(error);
  }
}
