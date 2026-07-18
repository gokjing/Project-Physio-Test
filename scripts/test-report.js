import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

// Parse .env.local
const envPath = path.resolve('.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([\w\.\-]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    let key = match[1];
    let value = match[2] || '';
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
    env[key] = value.trim();
  }
});

// Set process env so that the server client creator finds them
process.env.NEXT_PUBLIC_SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
process.env.SUPABASE_SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;

// Import our schema-fallback library
import { getPartnersColumns, enrichPartner, preparePartnerPayload } from '../lib/crm/schema-fallback.js';

async function run() {
  console.log('Discovering columns...');
  const columns = await getPartnersColumns();
  console.log('Discovered columns in test script:', columns);

  // Test enriching a partner row with metadata in notes
  const mockDbRow = {
    id: 'p-1',
    company_name: 'Alpha Physio',
    notes: '[Metadata:{"commission_rate":12.5,"referral_id":"PHY-ALPHA-1","partner_category":"Physicians","last_touch_date":"2026-05-20"}] Please check this partner.'
  };

  const enriched = enrichPartner(mockDbRow);
  console.log('\n--- Enriched Partner ---');
  console.log('Notes:', enriched.notes);
  console.log('Commission Rate:', enriched.commission_rate);
  console.log('Referral ID:', enriched.referral_id);
  console.log('Category:', enriched.partner_category);
  console.log('Last Touch Date:', enriched.last_touch_date);
  console.log('Referred Name:', enriched.referred_name);

  // Test preparing insert/update payload
  const updatedData = {
    company_name: 'Alpha Physio LLC',
    commission_rate: 15,
    referral_id: 'PHY-ALPHA-NEW',
    notes: 'New notes about Alpha Physio'
  };

  const payload = await preparePartnerPayload(updatedData, mockDbRow);
  console.log('\n--- Prepared Payload ---');
  console.log(payload);
}

run().catch(console.error);
