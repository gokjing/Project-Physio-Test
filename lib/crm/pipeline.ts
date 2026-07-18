import { PartnerStage, PARTNER_STAGES, normalizePartnerStage } from '../../constants/partner-stages';
import { Partner } from '../../types/crm';
import { createClient } from '../supabase/server';
import { getPartner, updatePartner } from './partners';
import { enrichPartner } from './schema-fallback';

export type PartnerPipelineCard = Pick<
  Partner,
  'id' | 'company_name' | 'preferred_name' | 'partner_category' | 'partner_stage' | 'referral_id' | 'status' | 'notes'
> & {
  contact_name?: string | null;
};

export type PartnerPipelineBoard = {
  stages: Record<PartnerStage, { count: number; partners: PartnerPipelineCard[] }>;
  totalCount: number;
};

export async function listPartnerPipeline(locationId: string, user?: { id: string; role: string }): Promise<PartnerPipelineBoard> {
  const supabase = createClient();

  let query = supabase
    .from('partners')
    .select('*, contacts(first_name, last_name, status)')
    .eq('location_id', locationId)
    .neq('status', 'archived')
    .order('created_at', { ascending: false });

  if (user && user.role !== 'super_admin') {
    query = query.eq('created_by', user.id);
  }

  const { data, error } = await query;
  if (error) throw error;

  const stages = Object.fromEntries(
    PARTNER_STAGES.map(stage => [stage, { count: 0, partners: [] as PartnerPipelineCard[] }])
  ) as PartnerPipelineBoard['stages'];

  for (const rawPartner of data || []) {
    const partner = enrichPartner(rawPartner);
    const stage = normalizePartnerStage(partner.partner_stage);
    const activeContact = (rawPartner.contacts || []).find((contact: any) => contact.status !== 'archived')
      || (rawPartner.contacts || [])[0];
    const contactName = activeContact
      ? `${activeContact.first_name || ''} ${activeContact.last_name || ''}`.trim()
      : null;

    stages[stage].partners.push({
      id: partner.id,
      company_name: partner.company_name,
      preferred_name: partner.preferred_name,
      partner_category: partner.partner_category,
      partner_stage: stage,
      referral_id: partner.referral_id,
      status: partner.status,
      notes: partner.notes,
      contact_name: contactName,
    });
    stages[stage].count += 1;
  }

  return {
    stages,
    totalCount: (data || []).length,
  };
}

export async function getPartnerPipelineCard(locationId: string, id: string, user?: { id: string; role: string }) {
  const partner = await getPartner(locationId, id, user);
  return {
    ...partner,
    partner_stage: normalizePartnerStage(partner.partner_stage),
  };
}

export async function updatePartnerPipelineStage(
  locationId: string,
  id: string,
  stage: PartnerStage,
  user: { id: string; role: string }
) {
  return updatePartner(locationId, id, { partner_stage: normalizePartnerStage(stage) }, user.id, user);
}
