import { NextRequest } from 'next/server';
import { ok, err } from '../../../../../../lib/api/response';
import { requireAutomationToken } from '../../../../../../lib/automation/auth';
import { uploadAutomationFile } from '../../../../../../lib/automation/pipeline';
import { ValidationError } from '../../../../../../lib/api/errors';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    requireAutomationToken(request);
    const formData = await request.formData();
    const fileKey = formData.get('file_key') as string | null;
    const file = formData.get('file') as File | null;
    const downloadedAt = formData.get('downloaded_at') as string | null;
    const originalFileName = (formData.get('original_file_name') as string | null) || file?.name || null;

    if (!fileKey) throw new ValidationError('file_key is required.');
    if (!file) throw new ValidationError('file is required.');
    if (!originalFileName) throw new ValidationError('original_file_name could not be resolved.');

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadAutomationFile(params.id, fileKey, originalFileName, buffer, downloadedAt);
    return ok(result);
  } catch (error: any) {
    console.error('API POST /api/automation/runs/[id]/upload Error:', error);
    return err(error);
  }
}
