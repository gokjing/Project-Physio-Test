import { NextRequest } from 'next/server';
import fs from 'fs';
import path from 'path';
import { requireAuth, requireFunctionPermission } from '../../../../../../lib/supabase/permissions';
import { ok, err } from '../../../../../../lib/api/response';
import { ValidationError } from '../../../../../../lib/api/errors';
import { updateEmployee } from '../../../../../../lib/hr/employees';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'hr.employees.write');
    
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    
    if (!file) {
      throw new ValidationError('No file was uploaded.');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = file.name;
    const mimeType = file.type;
    
    // Ensure local public/uploads directory exists
    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Generate unique file name
    const fileExt = path.extname(fileName);
    const uniqueFileName = `cv-${params.id}-${Date.now()}${fileExt}`;
    const filePath = path.join(uploadDir, uniqueFileName);
    
    // Write file to local disk
    fs.writeFileSync(filePath, buffer);
    const relativeUrl = `/uploads/${uniqueFileName}`;

    // Update employee record with cv_url and cv_name
    const updated = await updateEmployee(params.id, {
      cv_url: relativeUrl,
      cv_name: fileName,
    });

    return ok(updated);
  } catch (error: any) {
    return err(error);
  }
}
