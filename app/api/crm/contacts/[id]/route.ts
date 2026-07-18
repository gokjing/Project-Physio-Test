import { NextRequest } from 'next/server';
import { requireAuth, requireFunctionPermission } from '../../../../../lib/supabase/permissions';
import { getContact, updateContact, deleteContact } from '../../../../../lib/crm/contacts';
import { UpdateContactSchema } from '../../../../../lib/validations/contacts';
import { ok, err } from '../../../../../lib/api/response';
import { ValidationError } from '../../../../../lib/api/errors';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth();
    await requireFunctionPermission(user, 'crm.contacts.read');
    const contact = await getContact(user.location_id, params.id, user);
    return ok(contact);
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
    await requireFunctionPermission(user, 'crm.contacts.write');
    const body = await request.json();

    const parsed = UpdateContactSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Validation failed.', parsed.error.format());
    }

    const contact = await updateContact(user.location_id, params.id, parsed.data, user);
    return ok(contact);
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
    await requireFunctionPermission(user, 'crm.contacts.write');
    const contact = await deleteContact(user.location_id, params.id, user);
    return ok({
      ...contact,
      message: 'Contact archived successfully.',
      contact,
    });
  } catch (error: any) {
    return err(error);
  }
}
