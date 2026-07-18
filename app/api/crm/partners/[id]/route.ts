import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';
import { getPartnerFull, updatePartner, deletePartner } from '../../../../../lib/crm/partners';
import { UpdatePartnerSchema } from '../../../../../lib/validations/partners';
import { ok, err } from '../../../../../lib/api/response';
import { ValidationError } from '../../../../../lib/api/errors';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.read');
    const partner = await getPartnerFull(user.location_id, params.id, user);
    return ok(partner);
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
    await requireFunctionPermission(user, 'crm.partners.write');
    const body = await request.json();

    const parsed = UpdatePartnerSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.format());
    }

    const partner = await updatePartner(user.location_id, params.id, parsed.data, user.id, user);
    return ok(partner);
  } catch (error: any) {
    return err(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.write');
    const partner = await deletePartner(user.location_id, params.id, user);
    return ok({
      ...partner,
      message: 'Partner archived successfully.',
      partner,
    });
  } catch (error: any) {
    return err(error);
  }
}
