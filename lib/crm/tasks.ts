import { createClient } from '../supabase/server';
import { CrmTask, CrmTaskInsert, CrmTaskUpdate } from '../../types/crm';
import { NotFoundError } from '../api/errors';
import { validateLinkedEntities } from './validate-links';

export async function listTasks(
  locationId: string,
  filters: {
    status?: string;
    priority?: string;
    assigned_to?: string;
    partner_id?: string;
    contact_id?: string;
    opportunity_id?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {},
  user?: { id: string; role: string }
) {
  const supabase = createClient();
  const {
    status = 'all',
    priority = 'all',
    assigned_to,
    partner_id,
    contact_id,
    opportunity_id,
    search,
    page = 1,
    limit = 10,
  } = filters;
  const offset = (page - 1) * limit;

  let query = supabase
    .from('crm_tasks')
    .select('*, partners(company_name), contacts(first_name, last_name), user_profiles!crm_tasks_assigned_to_fkey(full_name)', { count: 'exact' })
    .eq('location_id', locationId);

  // Creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    query = query.eq('created_by', user.id);
  }

  // Status Filter
  if (status && status !== 'all') {
    query = query.eq('status', status);
  } else if (status === 'all') {
    query = query.neq('status', 'archived');
  }

  // Priority Filter
  if (priority && priority !== 'all') {
    query = query.eq('priority', priority);
  }

  // Assigned To Filter
  if (assigned_to) {
    query = query.eq('assigned_to', assigned_to);
  }

  // Linked Entities
  if (partner_id) query = query.eq('partner_id', partner_id);
  if (contact_id) query = query.eq('contact_id', contact_id);
  if (opportunity_id) query = query.eq('opportunity_id', opportunity_id);

  // Search Filter
  if (search) {
    query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
  }

  // Pagination & Order
  query = query
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    tasks: (data || []).map((t: any) => ({
      ...t,
      partner_name: t.partners?.company_name || null,
      contact_name: t.contacts ? `${t.contacts.first_name} ${t.contacts.last_name}`.trim() : null,
      assigned_to_name: t.user_profiles?.full_name || null,
      partners: undefined,
      contacts: undefined,
      user_profiles: undefined,
    })),
    total: count || 0,
  };
}

export async function getTask(locationId: string, id: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  const { data: task, error } = await supabase
    .from('crm_tasks')
    .select('*, partners(company_name), contacts(first_name, last_name), user_profiles!crm_tasks_assigned_to_fkey(full_name)')
    .eq('location_id', locationId)
    .eq('id', id)
    .single();

  if (error || !task) {
    throw new NotFoundError('Task not found.');
  }

  // Enforce creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    if (task.created_by !== user.id) {
      throw new NotFoundError('Task not found.');
    }
  }

  return {
    ...task,
    partner_name: task.partners?.company_name || null,
    contact_name: task.contacts ? `${task.contacts.first_name} ${task.contacts.last_name}`.trim() : null,
    assigned_to_name: task.user_profiles?.full_name || null,
    partners: undefined,
    contacts: undefined,
    user_profiles: undefined,
  };
}

export async function createTask(locationId: string, userId: string, data: Partial<CrmTaskInsert>) {
  const supabase = createClient();

  await validateLinkedEntities(locationId, {
    partner_id: data.partner_id,
    contact_id: data.contact_id,
    opportunity_id: data.opportunity_id,
    assigned_to: data.assigned_to,
  });

  const { data: task, error } = await supabase
    .from('crm_tasks')
    .insert({
      ...data,
      location_id: locationId,
      created_by: userId,
    })
    .select()
    .single();

  if (error) throw error;
  return task as CrmTask;
}

export async function updateTask(locationId: string, id: string, data: CrmTaskUpdate, user?: { id: string; role: string }) {
  const supabase = createClient();

  // Verify existence and ownership
  await getTask(locationId, id, user);

  // Validate linked entities if they are changing
  if (
    data.partner_id !== undefined ||
    data.contact_id !== undefined ||
    data.opportunity_id !== undefined ||
    data.assigned_to !== undefined
  ) {
    await validateLinkedEntities(locationId, {
      partner_id: data.partner_id,
      contact_id: data.contact_id,
      opportunity_id: data.opportunity_id,
      assigned_to: data.assigned_to,
    });
  }

  const { data: task, error } = await supabase
    .from('crm_tasks')
    .update(data)
    .eq('location_id', locationId)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;

  return task as CrmTask;
}

export async function deleteTask(locationId: string, id: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  // Verify existence and ownership
  await getTask(locationId, id, user);

  const { data: task, error } = await supabase
    .from('crm_tasks')
    .delete()
    .eq('location_id', locationId)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return task as CrmTask;
}
