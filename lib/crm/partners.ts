import { createClient } from '../supabase/server';
import { Partner, PartnerInsert, PartnerUpdate } from '../../types/crm';
import { ForbiddenError, NotFoundError, ValidationError } from '../api/errors';
import { enrichPartner, preparePartnerPayload, getPartnersColumns } from './schema-fallback';
import { normalizePartnerStage } from '../../constants/partner-stages';

export const REFERRAL_READY_PARTNER_STAGE = 'Agreement Signed';

export async function listPartners(
  locationId: string,
  filters: { search?: string; status?: string; partner_category?: string; partner_stage?: string; page?: number; limit?: number } = {},
  user?: { id: string; role: string }
) {
  const supabase = createClient();
  const { search, status = 'all', partner_category = 'all', partner_stage = 'all', page = 1, limit = 10 } = filters;
  const offset = (page - 1) * limit;

  const columns = await getPartnersColumns();

  let query = supabase
    .from('partners')
    .select('*', { count: 'exact' })
    .eq('location_id', locationId);

  // Creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    query = query.eq('created_by', user.id);
  }

  // Status is internal for now. Default list excludes archived partners.
  if (status && status !== 'all') {
    query = query.eq('status', status);
  } else if (status === 'all') {
    query = query.neq('status', 'archived');
  }

  // SQL-level category filter (only if column exists)
  if (partner_category && partner_category !== 'all' && columns.includes('partner_category')) {
    query = query.eq('partner_category', partner_category);
  }

  // SQL-level search filter (only on columns that exist)
  if (search) {
    const searchTerms: string[] = [];
    if (columns.includes('company_name')) searchTerms.push(`company_name.ilike.%${search}%`);
    if (columns.includes('referral_id')) searchTerms.push(`referral_id.ilike.%${search}%`);
    if (columns.includes('partner_stage')) searchTerms.push(`partner_stage.ilike.%${search}%`);
    if (searchTerms.length > 0) {
      query = query.or(searchTerms.join(','));
    }
  }

  // Pagination & Order
  query = query.order('created_at', { ascending: false });

  // If we are doing local filtering (because partner_category is missing and requested,
  // or because partner_stage needs normalized legacy label handling),
  // we must fetch all matching status/location partners and apply JS filtering, then paginate.
  const useLocalFiltering = 
    (partner_category && partner_category !== 'all' && !columns.includes('partner_category'))
    || (partner_stage && partner_stage !== 'all');

  let finalPartners: any[] = [];
  let totalCount = 0;

  if (useLocalFiltering) {
    const { data, error } = await query;
    if (error) throw error;

    let enriched = (data || []).map(enrichPartner);

    // Apply category filter locally
    if (partner_category && partner_category !== 'all') {
      enriched = enriched.filter(p => p.partner_category === partner_category);
    }

    if (partner_stage && partner_stage !== 'all') {
      enriched = enriched.filter(p => normalizePartnerStage(p.partner_stage) === partner_stage);
    }

    // Apply search filter locally
    if (search) {
      const s = search.toLowerCase();
      enriched = enriched.filter(p => 
        String(p.company_name || '').toLowerCase().includes(s) ||
        String(p.referral_id || '').toLowerCase().includes(s) ||
        String(p.partner_stage || '').toLowerCase().includes(s)
      );
    }

    totalCount = enriched.length;
    finalPartners = enriched.slice(offset, offset + limit);
  } else {
    // Standard SQL pagination
    query = query.range(offset, offset + limit - 1);
    const { data, count, error } = await query;
    if (error) throw error;
    finalPartners = (data || []).map(enrichPartner);
    totalCount = count || 0;
  }

  const partnerIds = finalPartners.map(p => p.id);
  if (partnerIds.length === 0) {
    return { partners: [], total: totalCount };
  }

  // Fetch related metadata in parallel to avoid N+1 queries
  const [contacts, tasks, documents, referrals] = await Promise.all([
    supabase
      .from('contacts')
      .select('*')
      .eq('location_id', locationId)
      .in('partner_id', partnerIds)
      .neq('status', 'archived')
      .order('created_at', { ascending: false }),
    supabase
      .from('crm_tasks')
      .select('partner_id, status')
      .eq('location_id', locationId)
      .in('partner_id', partnerIds)
      .neq('status', 'archived'),
    supabase
      .from('crm_documents')
      .select('partner_id')
      .eq('location_id', locationId)
      .in('partner_id', partnerIds),
    supabase
      .from('mv_partner_referrals' as any)
      .select('*')
      .eq('location_id', locationId)
      .in('partner_id', partnerIds)
  ]);

  const enriched = finalPartners.map(partner => {
    const partnerContacts = (contacts.data || []).filter(c => c.partner_id === partner.id);
    const keyContact = partnerContacts[0] || null; // Primary active contact

    const partnerTasks = (tasks.data || []).filter(t => t.partner_id === partner.id);
    const pendingTasks = partnerTasks.filter(t => t.status !== 'done').length;

    const docsCount = (documents.data || []).filter(d => d.partner_id === partner.id).length;

    const partnerRefs = (referrals.data || []).filter(r => r.partner_id === partner.id);
    const totalRevenue = partnerRefs.reduce((sum, r) => sum + (Number(r.referral_revenue) || 0), 0);
    const totalPatients = partnerRefs.reduce((sum, r) => sum + (Number(r.referral_patients) || 0), 0);
    const commissionRate = Number(partner.commission_rate) || 0;
    const commissionOwed = totalRevenue * (commissionRate / 100);

    return {
      ...partner,
      contacts: partnerContacts,
      keyContact,
      pendingTasks,
      documentsCount: docsCount,
      referralStats: { totalRevenue, totalPatients, commissionOwed }
    };
  });

  return {
    partners: enriched,
    total: totalCount,
  };
}

export async function getPartner(locationId: string, id: string, user?: { id: string; role: string }) {
  const supabase = createClient();
  
  const { data: partner, error } = await supabase
    .from('partners')
    .select('*')
    .eq('location_id', locationId)
    .eq('id', id)
    .single();

  if (error || !partner) {
    throw new NotFoundError('Partner not found.');
  }

  const enrichedPartner = enrichPartner(partner);

  // Enforce creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    if (enrichedPartner.created_by !== user.id) {
      throw new NotFoundError('Partner not found.');
    }
  }

  // Fetch linked entity counts
  const [contacts, activities, opportunities, tasks] = await Promise.all([
    supabase.from('contacts').select('*', { count: 'exact', head: true }).eq('partner_id', id),
    supabase.from('crm_activities').select('*', { count: 'exact', head: true }).eq('partner_id', id),
    supabase.from('crm_opportunities').select('*', { count: 'exact', head: true }).eq('partner_id', id),
    supabase.from('crm_tasks').select('*', { count: 'exact', head: true }).eq('partner_id', id),
  ]);

  return {
    ...enrichedPartner,
    counts: {
      contacts: contacts.count || 0,
      activities: activities.count || 0,
      opportunities: opportunities.count || 0,
      tasks: tasks.count || 0,
    },
  };
}

export async function getPartnerFull(locationId: string, id: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  const { data: partner, error } = await supabase
    .from('partners')
    .select('*')
    .eq('location_id', locationId)
    .eq('id', id)
    .single();

  if (error || !partner) {
    throw new NotFoundError('Partner not found.');
  }

  const enrichedPartner = enrichPartner(partner);

  // Enforce creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    if (enrichedPartner.created_by !== user.id) {
      throw new NotFoundError('Partner not found.');
    }
  }

  const [contacts, activities, opportunities, tasks, referrals] = await Promise.all([
    supabase
      .from('contacts')
      .select('*')
      .eq('location_id', locationId)
      .eq('partner_id', id)
      .neq('status', 'archived')
      .order('created_at', { ascending: false }),
    supabase
      .from('crm_activities')
      .select('*', { count: 'exact', head: true })
      .eq('location_id', locationId)
      .eq('partner_id', id),
    supabase
      .from('crm_opportunities')
      .select('*', { count: 'exact', head: true })
      .eq('location_id', locationId)
      .eq('partner_id', id),
    supabase
      .from('crm_tasks')
      .select('*', { count: 'exact', head: true })
      .eq('location_id', locationId)
      .eq('partner_id', id),
    supabase
      .from('mv_partner_referrals' as any)
      .select('*')
      .eq('location_id', locationId)
      .eq('partner_id', id),
  ]);

  if (contacts.error) throw contacts.error;
  if (activities.error) throw activities.error;
  if (opportunities.error) throw opportunities.error;
  if (tasks.error) throw tasks.error;
  if (referrals.error) throw referrals.error;

  const referralRows = (referrals.data || []) as any[];
  const totalReferralRevenue = referralRows.reduce(
    (sum, referral) => sum + (Number(referral.referral_revenue) || 0),
    0
  );
  const totalReferralPatients = referralRows.reduce(
    (sum, referral) => sum + (Number(referral.referral_patients) || 0),
    0
  );
  const totalReferralSessions = referralRows.reduce(
    (sum, referral) => sum + (Number(referral.referral_sessions) || 0),
    0
  );
  const commissionRate = Number(enrichedPartner.commission_rate) || 0;
  const commissionOwed = totalReferralRevenue * (commissionRate / 100);

  return {
    ...enrichedPartner,
    contacts: contacts.data || [],
    counts: {
      contacts: contacts.data?.length || 0,
      activities: activities.count || 0,
      opportunities: opportunities.count || 0,
      tasks: tasks.count || 0,
    },
    referralSummary: {
      totalRevenue: totalReferralRevenue,
      totalPatients: totalReferralPatients,
      totalSessions: totalReferralSessions,
      commissionRate,
      commissionOwed,
      monthlyBreakdown: referralRows.sort((a, b) => String(a.month).localeCompare(String(b.month))),
    },
  };
}

export async function listPartnerOptions(locationId: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  let query = supabase
    .from('partners')
    .select('id, company_name')
    .eq('location_id', locationId)
    .eq('status', 'active');

  // Creator check for non-super-admin roles
  if (user && user.role !== 'super_admin') {
    query = query.eq('created_by', user.id);
  }

  query = query.order('company_name');

  const { data, error } = await query;

  if (error) throw error;
  return data || [];
}

export async function createPartner(locationId: string, userId: string, data: any) {
  const supabase = createClient();

  const {
    key_contact_first_name,
    key_contact_last_name,
    key_contact_email,
    key_contact_phone,
    key_contact_job_title,
    ...partnerData
  } = data;

  // Referral IDs are created later through an explicit confirmation action.
  let computedNextFollowUp: string | null = null;
  if (partnerData.last_touch_date) {
    const lastTouch = new Date(partnerData.last_touch_date);
    const interval = Number(partnerData.contact_interval !== undefined ? partnerData.contact_interval : 30);
    lastTouch.setDate(lastTouch.getDate() + interval);
    computedNextFollowUp = lastTouch.toISOString();
  }

  const rawPartnerPayload = {
    company_name: partnerData.company_name,
    preferred_name: partnerData.preferred_name || null,
    referral_id: null,
    partner_category: normalizePartnerCategory(partnerData.partner_category),
    partner_stage: normalizePartnerStage(partnerData.partner_stage),
    commission_rate: Number(partnerData.commission_rate) || 0,
    status: partnerData.status || 'active',
    address: partnerData.address || null,
    website: partnerData.website || null,
    notes: partnerData.notes || null,
    created_at: partnerData.created_at || new Date().toISOString(),
    location_id: locationId,
    created_by: userId,
    last_touch_date: partnerData.last_touch_date || null,
    contact_interval: partnerData.contact_interval !== undefined ? Number(partnerData.contact_interval) : 30,
    next_follow_up: computedNextFollowUp,
  };

  const payload = await preparePartnerPayload(rawPartnerPayload);

  const { data: partner, error } = await supabase
    .from('partners')
    .insert(payload)
    .select()
    .single();

  if (error) throw error;

  const enrichedPartner = enrichPartner(partner);

  // 3. Create contact person if contact fields are provided
  if (key_contact_first_name || key_contact_last_name || key_contact_email || key_contact_phone) {
    const { error: contactError } = await supabase
      .from('contacts')
      .insert({
        location_id: locationId,
        partner_id: enrichedPartner.id,
        first_name: key_contact_first_name || '',
        last_name: key_contact_last_name || '',
        email: key_contact_email || null,
        phone: key_contact_phone || null,
        job_title: key_contact_job_title || null,
        status: 'active',
        created_by: userId,
      });
    if (contactError) {
      console.error('Failed to create key contact:', contactError);
    }
  }

  return enrichedPartner as Partner;
}

export async function updatePartner(locationId: string, id: string, data: any, userId?: string, user?: { id: string; role: string }) {
  const supabase = createClient();

  const {
    key_contact_first_name,
    key_contact_last_name,
    key_contact_email,
    key_contact_phone,
    key_contact_job_title,
    ...partnerData
  } = data;

  // 1. Verify existence and ownership
  const existingPartner = await getPartner(locationId, id, user);

  // 2. Prepare update payload
  const rawUpdatePayload: any = {};
  if (partnerData.company_name !== undefined) rawUpdatePayload.company_name = partnerData.company_name;
  if (partnerData.preferred_name !== undefined) rawUpdatePayload.preferred_name = partnerData.preferred_name || null;
  if (partnerData.referral_id !== undefined && partnerData.referral_id !== existingPartner.referral_id) {
    if (!existingPartner.referral_id) {
      throw new ValidationError('Use the Create Referral ID confirmation after the partner is ready.');
    }
    if (user?.role !== 'super_admin') {
      throw new ForbiddenError('Only super admin can edit an existing referral ID.');
    }
    rawUpdatePayload.referral_id = partnerData.referral_id || existingPartner.referral_id;
  }
  if (partnerData.partner_category !== undefined) rawUpdatePayload.partner_category = normalizePartnerCategory(partnerData.partner_category);
  if (partnerData.partner_stage !== undefined) rawUpdatePayload.partner_stage = normalizePartnerStage(partnerData.partner_stage);
  if (partnerData.commission_rate !== undefined) rawUpdatePayload.commission_rate = Number(partnerData.commission_rate) || 0;
  if (partnerData.status !== undefined) rawUpdatePayload.status = partnerData.status;
  if (partnerData.address !== undefined) rawUpdatePayload.address = partnerData.address;
  if (partnerData.website !== undefined) rawUpdatePayload.website = partnerData.website;
  if (partnerData.notes !== undefined) rawUpdatePayload.notes = partnerData.notes;
  if (partnerData.created_at !== undefined) rawUpdatePayload.created_at = partnerData.created_at;

  if (partnerData.last_touch_date !== undefined) rawUpdatePayload.last_touch_date = partnerData.last_touch_date || null;
  if (partnerData.contact_interval !== undefined) rawUpdatePayload.contact_interval = Number(partnerData.contact_interval) || 30;

  // Manual fallback calculation in case DB trigger is not active
  const activeLastTouch = partnerData.last_touch_date !== undefined ? partnerData.last_touch_date : existingPartner.last_touch_date;
  const activeInterval = partnerData.contact_interval !== undefined ? Number(partnerData.contact_interval) : Number(existingPartner.contact_interval || 30);
  
  if (activeLastTouch) {
    const lastTouch = new Date(activeLastTouch);
    lastTouch.setDate(lastTouch.getDate() + activeInterval);
    rawUpdatePayload.next_follow_up = lastTouch.toISOString();
  } else {
    rawUpdatePayload.next_follow_up = null;
  }

  // Load the raw notes (which has [Metadata:...]) from DB so we don't overwrite other fields
  const columns = await getPartnersColumns();
  let existingPartnerEnriched = { ...existingPartner };
  
  const { data: rawPartner } = await supabase
    .from('partners')
    .select('notes')
    .eq('id', id)
    .single();
  if (rawPartner) {
    existingPartnerEnriched.rawNotes = rawPartner.notes;
  }

  const payload = await preparePartnerPayload(rawUpdatePayload, existingPartnerEnriched);

  const { data: partner, error } = await supabase
    .from('partners')
    .update(payload)
    .eq('location_id', locationId)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;

  const enrichedPartner = enrichPartner(partner);

  // 3. Update or create the primary contact record
  if (
    key_contact_first_name !== undefined ||
    key_contact_last_name !== undefined ||
    key_contact_email !== undefined ||
    key_contact_phone !== undefined ||
    key_contact_job_title !== undefined
  ) {
    const { data: existingContacts } = await supabase
      .from('contacts')
      .select('*')
      .eq('partner_id', id)
      .neq('status', 'archived')
      .order('created_at', { ascending: true });

    const primaryContact = existingContacts?.[0];

    if (primaryContact) {
      const contactPayload: any = {};
      if (key_contact_first_name !== undefined) contactPayload.first_name = key_contact_first_name || '';
      if (key_contact_last_name !== undefined) contactPayload.last_name = key_contact_last_name || '';
      if (key_contact_email !== undefined) contactPayload.email = key_contact_email || null;
      if (key_contact_phone !== undefined) contactPayload.phone = key_contact_phone || null;
      if (key_contact_job_title !== undefined) contactPayload.job_title = key_contact_job_title || null;

      await supabase
        .from('contacts')
        .update(contactPayload)
        .eq('id', primaryContact.id);
    } else {
      await supabase
        .from('contacts')
        .insert({
          location_id: locationId,
          partner_id: id,
          first_name: key_contact_first_name || '',
          last_name: key_contact_last_name || '',
          email: key_contact_email || null,
          phone: key_contact_phone || null,
          job_title: key_contact_job_title || null,
          status: 'active',
          created_by: userId || existingPartner.created_by || null,
        });
    }
  }

  return enrichedPartner as Partner;
}

export async function createReferralIdForPartner(
  locationId: string,
  partnerId: string,
  user: { id: string; role: string }
): Promise<Partner> {
  const supabase = createClient();
  const existingPartner = await getPartner(locationId, partnerId, user);
  const partner = enrichPartner(existingPartner);

  if (partner.referral_id) {
    throw new ValidationError('This partner already has a referral ID.');
  }

  if (partner.partner_stage !== REFERRAL_READY_PARTNER_STAGE) {
    throw new ValidationError('Referral ID can only be created after the partner stage is Agreement Signed.');
  }

  const { count, error: documentsError } = await supabase
    .from('crm_documents')
    .select('id', { count: 'exact', head: true })
    .eq('location_id', locationId)
    .eq('partner_id', partnerId);

  if (documentsError) throw documentsError;
  if (!count) {
    throw new ValidationError('Upload the signed partnership agreement before creating a referral ID.');
  }

  const referralId = await buildCategorySequenceReferralId(locationId, partnerId, normalizePartnerCategory(partner.partner_category));
  const payload = await preparePartnerPayload({ referral_id: referralId }, partner);

  const { data, error } = await supabase
    .from('partners')
    .update(payload)
    .eq('location_id', locationId)
    .eq('id', partnerId)
    .select()
    .single();

  if (error) throw error;
  return enrichPartner(data) as Partner;
}

async function buildCategorySequenceReferralId(locationId: string, partnerId: string, category: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('partners')
    .select('*')
    .eq('location_id', locationId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;

  const partners = (data || [])
    .map(enrichPartner)
    .filter(partner => normalizePartnerCategory(partner.partner_category) === category);
  const index = partners.findIndex(partner => partner.id === partnerId);
  const startingSequence = index >= 0 ? index + 1 : partners.length + 1;

  const existingReferralIds = new Set(
    (data || [])
      .map(partner => enrichPartner(partner).referral_id)
      .filter(Boolean)
  );

  let sequence = startingSequence;
  let referralId = formatReferralId(category, sequence);
  while (existingReferralIds.has(referralId)) {
    sequence += 1;
    referralId = formatReferralId(category, sequence);
  }

  return referralId;
}

function formatReferralId(category: string, sequence: number) {
  return `${category} - ${String(sequence).padStart(3, '0')}`;
}

function normalizePartnerCategory(value: string | null | undefined) {
  if (value === 'Physicians') return 'Clinical';
  if (value === 'Organizations') return 'Non-clinical';
  return value || 'Clinical';
}

export async function deletePartner(locationId: string, id: string, user?: { id: string; role: string }) {
  const supabase = createClient();
  
  // Verify ownership
  await getPartner(locationId, id, user);
  
  // Soft delete: status = 'archived'
  const { data: partner, error } = await supabase
    .from('partners')
    .update({ status: 'archived' })
    .eq('location_id', locationId)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return enrichPartner(partner) as Partner;
}
