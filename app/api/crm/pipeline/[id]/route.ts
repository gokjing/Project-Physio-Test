import { NextRequest } from 'next/server';
import { z } from 'zod';
import { PARTNER_STAGES } from '../../../../../constants/partner-stages';
import { ValidationError } from '../../../../../lib/api/errors';
import { ok, err } from '../../../../../lib/api/response';
import { getPartnerPipelineCard, updatePartnerPipelineStage } from '../../../../../lib/crm/pipeline';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';

const UpdatePipelinePartnerSchema = z.object({
  partner_stage: z.enum(PARTNER_STAGES),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.pipeline.read');
    return ok(await getPartnerPipelineCard(user.location_id, params.id, user));
  } catch (error: any) {
    return err(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.pipeline.write');
    const body = await request.json();

    const parsed = UpdatePipelinePartnerSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.format());
    }

    return ok(await updatePartnerPipelineStage(user.location_id, params.id, parsed.data.partner_stage, user));
  } catch (error: any) {
    return err(error);
  }
}
