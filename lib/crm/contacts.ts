import { createClient } from '../supabase/server';
import { Contact, ContactInsert, ContactUpdate } from '../../types/crm';
import { getPartner } from './partners';
import { NotFoundError, ValidationError } from '../api/errors';

export async function listContacts(
  locationId: string,
  filters: { partner_id?: string; search?: string; status?: string; page?: number; limit?: number } = {},
  user?: { id: string; role: string }
) {
  const supabase = createClient();
  const { partner_id, search, status = 'active', page = 1, limit = 10 } = filters;
  const offset = (page - 1) * limit;

  // Let's use a join to return partner company name in list as well
  let query = supabase
    .from('contacts')
    .select('*, partners(company_name)', { count: 'exact' })
    .eq('location_id', locationId);

  // Creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    query = query.eq('created_by', user.id);
  }

  // Filters
  if (partner_id) {
    query = query.eq('partner_id', partner_id);
  }

  if (status && status !== 'all') {
    query = query.eq('status', status);
  } else if (status === 'all') {
    query = query.neq('status', 'archived');
  }

  if (search) {
    query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,email.ilike.%${search}%`);
  }

  // Pagination & Order
  query = query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    contacts: (data || []).map((c: any) => ({
      ...c,
      partner_name: c.partners?.company_name || null,
      partners: undefined, // remove raw join field
    })),
    total: count || 0,
  };
}

export async function getContact(locationId: string, id: string, user?: { id: string; role: string }) {
  const supabase = createClient();
  
  const { data: contact, error } = await supabase
    .from('contacts')
    .select('*, partners(company_name)')
    .eq('location_id', locationId)
    .eq('id', id)
    .single();

  if (error || !contact) {
    throw new NotFoundError('Contact not found.');
  }

  // Enforce creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    if (contact.created_by !== user.id) {
      throw new NotFoundError('Contact not found.');
    }
  }

  // Fetch linked activities and tasks count for details
  const [activities, tasks] = await Promise.all([
    supabase.from('crm_activities').select('*', { count: 'exact', head: true }).eq('contact_id', id),
    supabase.from('crm_tasks').select('*', { count: 'exact', head: true }).eq('contact_id', id),
  ]);

  return {
    ...contact,
    partner_name: contact.partners?.company_name || null,
    partners: undefined,
    counts: {
      activities: activities.count || 0,
      tasks: tasks.count || 0,
    },
  };
}

export async function createContact(locationId: string, userId: string, data: Omit<ContactInsert, 'location_id' | 'created_by'>) {
  const supabase = createClient();

  // Validate that the partner belongs to the same location
  if (data.partner_id) {
    try {
      await getPartner(locationId, data.partner_id);
    } catch (err) {
      throw new ValidationError('Invalid partner: Partner does not exist in your location.');
    }
  }

  const { data: contact, error } = await supabase
    .from('contacts')
    .insert({
      ...data,
      location_id: locationId,
      created_by: userId,
    })
    .select()
    .single();

  if (error) throw error;

  // Auto-update the partner's creator to match the contact's creator
  if (data.partner_id) {
    await supabase
      .from('partners')
      .update({ created_by: userId })
      .eq('id', data.partner_id)
      .eq('location_id', locationId);
  }

  return contact as Contact;
}

export async function updateContact(locationId: string, id: string, data: ContactUpdate, user?: { id: string; role: string }) {
  const supabase = createClient();
  
  // Verify existence and ownership
  await getContact(locationId, id, user);

  // If partner_id is changing, validate it belongs to the same location
  if (data.partner_id) {
    try {
      await getPartner(locationId, data.partner_id);
    } catch (err) {
      throw new ValidationError('Invalid partner: Partner does not exist in your location.');
    }
  }

  const { data: contact, error } = await supabase
    .from('contacts')
    .update(data)
    .eq('location_id', locationId)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;

  // If partner_id is updated, also update the partner's created_by to match the contact's creator
  if (contact.partner_id && contact.created_by) {
    await supabase
      .from('partners')
      .update({ created_by: contact.created_by })
      .eq('id', contact.partner_id)
      .eq('location_id', locationId);
  }

  return contact as Contact;
}

export async function deleteContact(locationId: string, id: string, user?: { id: string; role: string }) {
  const supabase = createClient();
  
  // Soft delete: status = 'archived' after validating ownership
  await getContact(locationId, id, user);

  const { data: contact, error } = await supabase
    .from('contacts')
    .update({ status: 'archived' })
    .eq('location_id', locationId)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return contact as Contact;
}
