import fs from 'fs';
import path from 'path';

const BASE_URL = 'http://127.0.0.1:5180';
const MOCK_USER_ID = 'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9';

async function run() {
  // Create partner first
  const partnerRes = await fetch(`${BASE_URL}/api/crm/partners`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-mock-user-id': MOCK_USER_ID,
    },
    body: JSON.stringify({
      company_name: 'Apex Biotech Inc',
      address: '100 Health Way, Medical District',
      website: 'https://apexbiotech.com',
      notes: 'Promising biotech lead referred by Dr. Smith',
    }),
  });
  
  const partner = await partnerRes.json();
  console.log('Created partner status:', partnerRes.status);
  console.log('Created partner data:', partner);

  const testPartnerId = partner.data.id;

  // Create contact linked to partner
  const contactRes = await fetch(`${BASE_URL}/api/crm/contacts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-mock-user-id': MOCK_USER_ID,
    },
    body: JSON.stringify({
      partner_id: testPartnerId,
      first_name: 'Alice',
      last_name: 'Vance',
      email: 'alice.vance@apexbiotech.com',
    }),
  });

  const contact = await contactRes.json();
  console.log('Created contact status:', contactRes.status);
  console.log('Created contact data:', contact);

  const testContactId = contact.data.id;

  // Now create opportunity
  const oppRes = await fetch(`${BASE_URL}/api/crm/pipeline`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-mock-user-id': MOCK_USER_ID,
    },
    body: JSON.stringify({
      title: 'Apex Pilot Program Contract',
      stage: 'first_contact',
      value: 12500.00,
      probability: 60,
      partner_id: testPartnerId,
      contact_id: testContactId,
      notes: 'Target pilot program with 3 orthopedic specialists.',
    }),
  });

  const opp = await oppRes.json();
  console.log('Created opportunity status:', oppRes.status);
  console.log('Created opportunity error/data:', opp);
}

run().catch(console.error);
