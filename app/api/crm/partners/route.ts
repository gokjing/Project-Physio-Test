import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { listPartners, createPartner } from '../../../../lib/crm/partners';
import { ListPartnersQuerySchema, CreatePartnerSchema } from '../../../../lib/validations/partners';
import { ok, created, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.read');
    
    // Parse query params
    const { searchParams } = new URL(request.url);
    const rawParams = {
      search: searchParams.get('search') || undefined,
      status: searchParams.get('status') || undefined,
      partner_category: searchParams.get('partner_category') || undefined,
      partner_stage: searchParams.get('partner_stage') || undefined,
      page: searchParams.get('page') || undefined,
      limit: searchParams.get('limit') || undefined,
    };

    const parsed = ListPartnersQuerySchema.safeParse(rawParams);
    if (!parsed.success) {
      throw new ValidationError('Invalid query parameters.', parsed.error.format());
    }

    const { partners, total } = await listPartners(user.location_id, parsed.data, user);
    return ok(partners, {
      total,
      page: parsed.data.page,
      limit: parsed.data.limit,
      pages: Math.ceil(total / parsed.data.limit),
    });
  } catch (error: any) {
    return err(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.partners.write');
    const body = await request.json();

    const parsed = CreatePartnerSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.format());
    }

    const partner = await createPartner(user.location_id, user.id, parsed.data);
    return created(partner);
  } catch (error: any) {
    return err(error);
  }
}
