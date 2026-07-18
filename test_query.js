import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing env vars!');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const SOURCE_CATEGORY_LABELS = {
  'social media': 'Social Media',
  social_media: 'Social Media',
  'Social Media': 'Social Media',
  'walk-in': 'Walk-In',
  walk_in: 'Walk-in',
  'Walk-In': 'Walk-In',
  referral: 'Referrals',
  Referral: 'Referrals',
  marketing: 'Marketing',
  Marketing: 'Marketing',
  'patient referral': 'Patient Referral',
  'Patient Referral': 'Patient Referral',
  patients: 'Patients',
  Patients: 'Patients',
  other: 'Other',
  Other: 'Other',
};

function sourceCategoryLabel(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return SOURCE_CATEGORY_LABELS[normalized] || 'Other';
}

async function main() {
  const { data, error } = await supabase
    .from('mv_invoice_item_analytics')
    .select('invoice_date,payments_applied,sessions_sold,client_source_category')
    .eq('analytics_category', 'service')
    .gte('invoice_date', '2026-01-01')
    .lte('invoice_date', '2026-06-15');

  if (error) {
    console.error('DB Error:', error);
    process.exit(1);
  }

  console.log(`Fetched ${data.length} rows.`);

  const grouped = {};
  for (const row of data) {
    const label = sourceCategoryLabel(row.client_source_category);
    if (!grouped[label]) {
      grouped[label] = { count: 0, revenue: 0, sessions: 0 };
    }
    grouped[label].count++;
    grouped[label].revenue += parseFloat(row.payments_applied || 0);
    grouped[label].sessions += parseFloat(row.sessions_sold || 0);
  }

  console.log('Grouped results:');
  console.log(JSON.stringify(grouped, null, 2));
}

main();
