import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../../../lib/supabase/permissions';
import { createReferralIdForPartner } from '../../../../../../lib/crm/partners';
import { ok, err } from '../../../../../../lib/api/response';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.write');
    const partner = await createReferralIdForPartner(user.location_id, params.id, user);
    return ok(partner);
  } catch (error: any) {
    return err(error);
  }
}
