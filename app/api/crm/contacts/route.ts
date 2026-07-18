import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../lib/supabase/permissions';
import { listContacts, createContact } from '../../../../lib/crm/contacts';
import { ListContactsQuerySchema, CreateContactSchema } from '../../../../lib/validations/contacts';
import { ok, created, err } from '../../../../lib/api/response';
import { ValidationError } from '../../../../lib/api/errors';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.contacts.read');
    
    // Parse query params
    const { searchParams } = new URL(request.url);
    const rawParams = {
      partner_id: searchParams.get('partner_id') || undefined,
      search: searchParams.get('search') || undefined,
      status: searchParams.get('status') || undefined,
      page: searchParams.get('page') || undefined,
      limit: searchParams.get('limit') || undefined,
    };

    const parsed = ListContactsQuerySchema.safeParse(rawParams);
    if (!parsed.success) {
      throw new ValidationError('Invalid query parameters.', parsed.error.format());
    }

    const { contacts, total } = await listContacts(user.location_id, parsed.data, user);
    return ok(contacts, {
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
    await requireFunctionPermission(user, 'crm.contacts.write');
    const body = await request.json();

    const parsed = CreateContactSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.format());
    }

    const contact = await createContact(user.location_id, user.id, parsed.data);
    return created(contact);
  } catch (error: any) {
    return err(error);
  }
}
