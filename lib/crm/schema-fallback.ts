import { createClient } from '../supabase/server';
import { normalizePartnerStage } from '../../constants/partner-stages';

export interface PartnerMetadata {
  preferred_name?: string;
  commission_rate?: number;
  referral_id?: string;
  referred_name?: string;
  partner_category?: string;
  partner_stage?: string;
  last_touch_date?: string | null;
  contact_interval?: number;
  next_follow_up?: string | null;
}

let cachedColumns: string[] | null = null;
let discoveringPromise: Promise<string[]> | null = null;

// Discovers the columns of the partners table on the fly
export async function getPartnersColumns(): Promise<string[]> {
  if (cachedColumns) return cachedColumns;
  if (discoveringPromise) return discoveringPromise;

  discoveringPromise = (async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.from('partners').select('*').limit(1);
      if (!error && data && data.length > 0) {
        cachedColumns = Object.keys(data[0]);
        console.log('[Schema Discovery] Discovered partners columns from data:', cachedColumns);
      } else if (!error) {
        // Table is empty, let's do a trick: insert a dummy transaction rollback or query RPC, or fallback
        // We'll query postgrest OpenAPI or system tables if possible.
        // As a simpler fallback, let's query a known column to verify it, or just use a default safe list.
        // Let's see if we can do a select on commission_rate. If it fails, it's missing.
        const checkRate = await supabase.from('partners').select('commission_rate').limit(0);
        const hasCommissionRate = !checkRate.error;
        
        cachedColumns = [
          'id', 'location_id', 'company_name', 'industry', 'partner_type', 'status', 
          'address', 'website', 'notes', 'created_by', 'created_at', 'updated_at'
        ];

        if (hasCommissionRate) {
          cachedColumns.push('commission_rate');
          
          const checkRef = await supabase.from('partners').select('referral_id').limit(0);
          if (!checkRef.error) cachedColumns.push('referral_id');
          
          const checkReferred = await supabase.from('partners').select('referred_name').limit(0);
          if (!checkReferred.error) cachedColumns.push('referred_name');
          
          const checkCat = await supabase.from('partners').select('partner_category').limit(0);
          if (!checkCat.error) cachedColumns.push('partner_category');

          const checkStage = await supabase.from('partners').select('partner_stage').limit(0);
          if (!checkStage.error) cachedColumns.push('partner_stage');

          const checkPreferredName = await supabase.from('partners').select('preferred_name').limit(0);
          if (!checkPreferredName.error) cachedColumns.push('preferred_name');
          
          const checkTouch = await supabase.from('partners').select('last_touch_date').limit(0);
          if (!checkTouch.error) {
            cachedColumns.push('last_touch_date');
            cachedColumns.push('contact_interval');
            cachedColumns.push('next_follow_up');
          }
        }
        
        console.log('[Schema Discovery] Discovered empty partners table columns:', cachedColumns);
      } else {
        console.error('[Schema Discovery] Error fetching partners for discovery:', error);
      }
    } catch (e) {
      console.error('[Schema Discovery] Exception during partners column discovery:', e);
    }

    if (!cachedColumns) {
      // Hard fallback if everything fails
      cachedColumns = [
        'id', 'location_id', 'company_name', 'industry', 'partner_type', 'status', 
        'address', 'website', 'notes', 'created_by', 'created_at', 'updated_at'
      ];
    }
    return cachedColumns;
  })();

  return discoveringPromise;
}

// Extends a partner db record with our custom properties (which may live in the notes column as JSON)
export function enrichPartner(partner: any): any {
  if (!partner) return partner;
  
  let metadata: PartnerMetadata = {};
  const notes = partner.notes || '';
  
  // Look for JSON metadata block in notes
  const match = notes.match(/\[Metadata:({[\s\S]*?})\]/);
  if (match) {
    try {
      metadata = JSON.parse(match[1]);
    } catch (e) {
      console.error('[enrichPartner] Failed to parse partner notes metadata:', e);
    }
  }

  // Strip metadata block from clean notes
  const cleanNotes = notes.replace(/\[Metadata:({[\s\S]*?})\]/, '').trim();

  return {
    ...partner,
    notes: cleanNotes,
    commission_rate: partner.commission_rate !== undefined && partner.commission_rate !== null 
      ? Number(partner.commission_rate) 
      : (metadata.commission_rate ?? 0),
    preferred_name: partner.preferred_name !== undefined && partner.preferred_name !== null
      ? partner.preferred_name
      : (metadata.preferred_name ?? ''),
    referral_id: partner.referral_id !== undefined && partner.referral_id !== null 
      ? partner.referral_id 
      : (metadata.referral_id ?? ''),
    referred_name: partner.referred_name !== undefined && partner.referred_name !== null 
      ? partner.referred_name 
      : (metadata.referred_name ?? partner.company_name ?? ''),
    partner_category: normalizePartnerCategory(partner.partner_category !== undefined && partner.partner_category !== null
      ? partner.partner_category
      : (metadata.partner_category ?? 'Clinical')),
    partner_stage: normalizePartnerStage(partner.partner_stage !== undefined && partner.partner_stage !== null
      ? partner.partner_stage
      : (metadata.partner_stage ?? 'Prospect')),
    last_touch_date: partner.last_touch_date !== undefined && partner.last_touch_date !== null 
      ? partner.last_touch_date 
      : (metadata.last_touch_date ?? null),
    contact_interval: partner.contact_interval !== undefined && partner.contact_interval !== null 
      ? Number(partner.contact_interval) 
      : (metadata.contact_interval ?? 30),
    next_follow_up: partner.next_follow_up !== undefined && partner.next_follow_up !== null 
      ? partner.next_follow_up 
      : (metadata.next_follow_up ?? null),
  };
}

// Builds a safe insert/update payload based on which columns actually exist in the DB
export async function preparePartnerPayload(partnerData: any, existingPartner?: any): Promise<any> {
  const columns = await getPartnersColumns();
  const payload: any = {};
  const metadata: any = {};

  const standardFields = [
    'company_name', 'status', 'address', 'website', 'notes', 'created_by', 'created_at', 'location_id', 'industry', 'partner_type'
  ];
  
  const customFields = [
    'commission_rate', 'preferred_name', 'referral_id', 'referred_name', 'partner_category', 'partner_stage',
    'last_touch_date', 'contact_interval', 'next_follow_up'
  ];

  // Map values to payload (real column) or metadata (JSON in notes)
  for (const field of [...standardFields, ...customFields]) {
    if (partnerData[field] !== undefined) {
      if (columns.includes(field)) {
        payload[field] = partnerData[field];
      } else if (customFields.includes(field)) {
        metadata[field] = partnerData[field];
      }
    }
  }

  // Preserve existing metadata for fields that aren't being updated
  if (existingPartner) {
    const originalNotes = existingPartner.rawNotes ?? existingPartner.notes ?? '';
    const match = originalNotes.match(/\[Metadata:({[\s\S]*?})\]/);
    let originalMetadata: PartnerMetadata = {};
    if (match) {
      try {
        originalMetadata = JSON.parse(match[1]);
      } catch {}
    }
    
    // For custom fields that are NOT columns and NOT specified in partnerData, merge original values
    for (const field of customFields) {
      if (!columns.includes(field) && partnerData[field] === undefined && originalMetadata[field as keyof PartnerMetadata] !== undefined) {
        metadata[field] = originalMetadata[field as keyof PartnerMetadata];
      }
    }
  }

  // Construct notes with metadata block if metadata is not empty
  const rawNotes = partnerData.notes !== undefined ? partnerData.notes : (existingPartner ? existingPartner.notes : '');
  const cleanNotes = (rawNotes || '').replace(/\[Metadata:({[\s\S]*?})\]/, '').trim();

  if (Object.keys(metadata).length > 0) {
    payload.notes = `[Metadata:${JSON.stringify(metadata)}] ${cleanNotes}`.trim();
  } else {
    payload.notes = cleanNotes;
  }

  return payload;
}

function normalizePartnerCategory(value: string | null | undefined) {
  if (value === 'Physicians') return 'Clinical';
  if (value === 'Organizations') return 'Non-clinical';
  return value || 'Clinical';
}

let cachedStageType: 'old' | 'new' | null = null;
let discoveringStagePromise: Promise<'old' | 'new'> | null = null;

export async function getOpportunityStageType(): Promise<'old' | 'new'> {
  if (cachedStageType) return cachedStageType;
  if (discoveringStagePromise) return discoveringStagePromise;

  discoveringStagePromise = (async () => {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('crm_opportunities')
        .select('id')
        .eq('stage', 'prospect')
        .limit(0);
      
      if (error && error.code === '22P02') {
        cachedStageType = 'old';
        console.log('[Schema Discovery] crm_opportunities stage uses OLD enum (lead, qualification, etc.)');
      } else {
        cachedStageType = 'new';
        console.log('[Schema Discovery] crm_opportunities stage uses NEW enum (prospect, first_contact, etc.)');
      }
    } catch (e) {
      console.error('[Schema Discovery] Failed to discover stage enum type:', e);
      cachedStageType = 'new'; // Default fallback
    }
    return cachedStageType;
  })();

  return discoveringStagePromise;
}

// Map UI stage (new) to DB stage
export async function mapUiToDbStage(uiStage: string): Promise<string> {
  const type = await getOpportunityStageType();
  if (type === 'new') return uiStage;
  
  const mapping: Record<string, string> = {
    'prospect': 'lead',
    'first_contact': 'qualification',
    'discussion': 'proposal',
    'agreement_pending': 'negotiation',
    'active_referrer': 'won',
    'inactive': 'lost'
  };
  return mapping[uiStage] || 'lead';
}

// Map DB stage to UI stage (new)
export function mapDbToUiStage(dbStage: string): string {
  const mapping: Record<string, string> = {
    'lead': 'prospect',
    'qualification': 'first_contact',
    'proposal': 'discussion',
    'negotiation': 'agreement_pending',
    'won': 'active_referrer',
    'lost': 'inactive'
  };
  return mapping[dbStage] || dbStage;
}


