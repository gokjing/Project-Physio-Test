import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';
import { createAdminClient } from '../../../../../lib/supabase/server';
import { err } from '../../../../../lib/api/response';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { filename: string } }
) {
  try {
    // 1. Authenticate user
    const user = await requireAuth();
    
    // 2. Verify read permission
    await requireFunctionPermission(user, 'crm.partners.read');

    const { filename } = params;

    // 3. Download file from private bucket
    const supabase = createAdminClient();
    const { data, error } = await supabase.storage
      .from('crm-documents')
      .download(filename);

    if (error || !data) {
      return new NextResponse('File not found', { status: 404 });
    }

    // 4. Return as response stream
    const buffer = Buffer.from(await data.arrayBuffer());
    
    // Determine content type
    const ext = filename.split('.').pop()?.toLowerCase();
    let contentType = 'application/octet-stream';
    if (ext === 'pdf') contentType = 'application/pdf';
    else if (ext === 'png') contentType = 'image/png';
    else if (ext === 'jpg' || ext === 'jpeg') contentType = 'image/jpeg';
    else if (ext === 'txt') contentType = 'text/plain';

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    return err(error);
  }
}
