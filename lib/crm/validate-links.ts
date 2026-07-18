import { createClient } from '../supabase/server';
import { ValidationError } from '../api/errors';

interface LinkedEntities {
  partner_id?: string | null;
  contact_id?: string | null;
  opportunity_id?: string | null;
  assigned_to?: string | null;
}

const TABLE_MAP: Record<string, { table: string; label: string }> = {
  partner_id: { table: 'partners', label: 'Partner' },
  contact_id: { table: 'contacts', label: 'Contact' },
  opportunity_id: { table: 'crm_opportunities', label: 'Opportunity' },
  assigned_to: { table: 'user_profiles', label: 'Assignee' },
};

export async function validateLinkedEntities(locationId: string, links: LinkedEntities) {
  const supabase = createClient();
  const checks: Array<{ key: string; promise: Promise<any> }> = [];

  for (const [key, value] of Object.entries(links)) {
    if (!value || !TABLE_MAP[key]) continue;
    const { table } = TABLE_MAP[key];
    checks.push({
      key,
      promise: Promise.resolve(
        supabase
          .from(table as any)
          .select('id')
          .eq('location_id', locationId)
          .eq('id', value)
          .maybeSingle()
      ),
    });
  }

  if (checks.length === 0) return;

  const results = await Promise.all(checks.map(check => check.promise));

  for (let i = 0; i < results.length; i += 1) {
    if (results[i].error || !results[i].data) {
      const { label } = TABLE_MAP[checks[i].key];
      throw new ValidationError(
        `Invalid ${label.toLowerCase()}: ${label} does not exist in your location.`
      );
    }
  }
}
