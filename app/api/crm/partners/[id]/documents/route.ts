import { NextRequest } from 'next/server';
import path from 'path';
import { requireAuth, requireFunctionPermission } from '../../../../../../lib/supabase/permissions';
import { createClient, createAdminClient } from '../../../../../../lib/supabase/server';
import { ok, err } from '../../../../../../lib/api/response';
import { ValidationError } from '../../../../../../lib/api/errors';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.read');
    
    const supabase = createClient();
    const { data, error } = await supabase
      .from('crm_documents')
      .select('*')
      .eq('location_id', user.location_id)
      .eq('partner_id', params.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return ok(data || []);
  } catch (error: any) {
    return err(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.write');
    
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    
    if (!file) {
      throw new ValidationError('No file was uploaded.');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = file.name;
    const mimeType = file.type;
    
    // Generate unique file name
    const fileExt = path.extname(fileName);
    const uniqueFileName = `${params.id}-${Date.now()}${fileExt}`;
    
    // Upload file to private storage bucket in Supabase
    const supabaseAdmin = createAdminClient();
    const { error: uploadError } = await supabaseAdmin.storage
      .from('crm-documents')
      .upload(uniqueFileName, buffer, {
        contentType: mimeType,
        duplex: 'half',
      });

    if (uploadError) {
      throw uploadError;
    }

    const relativeUrl = `/api/uploads/crm-documents/${uniqueFileName}`;

    // Insert record in crm_documents table
    const supabase = createClient();
    const { data, error } = await supabase
      .from('crm_documents')
      .insert({
        location_id: user.location_id,
        partner_id: params.id,
        file_name: fileName,
        file_path: relativeUrl,
        mime_type: mimeType,
        uploaded_by: user.id,
      })
      .select()
      .single();

    if (error) {
      // Cleanup file if database insert fails
      await supabaseAdmin.storage.from('crm-documents').remove([uniqueFileName]);
      throw error;
    }

    return ok(data);
  } catch (error: any) {
    return err(error);
  }
}
