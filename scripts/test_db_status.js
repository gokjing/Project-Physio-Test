import pg from 'pg';
import { getDbConfig } from './db_config.js';
const { Client } = pg;

const dbConfig = getDbConfig();

async function test() {
  const client = new Client(dbConfig);
  try {
    await client.connect();
    console.log('Connected to database successfully!');
    
    const tables = [
      'locations', 'user_profiles', 'import_logs', 'audit_logs',
      'partners', 'contacts', 'crm_opportunities', 'crm_activities', 'crm_tasks', 'crm_notes', 'crm_documents',
      'patients', 'appointments', 'services', 'employees', 'employee_mapping', 'invoices', 'payments',
      'clinic_capacity_settings'
    ];
    
    for (const t of tables) {
      try {
        const res = await client.query(`SELECT count(*) FROM ${t}`);
        console.log(`- ${t}: ${res.rows[0].count} rows`);
      } catch (err) {
        console.log(`- ${t}: Error (${err.message})`);
      }
    }
    
    // Let's also check if there is a super_admin user
    try {
      const res = await client.query(`SELECT * FROM user_profiles LIMIT 5`);
      console.log('\nSample profiles:');
      console.log(res.rows);
    } catch (err) {
      console.log('Error querying profiles:', err.message);
    }
  } catch (err) {
    console.error('Connection failed:', err);
  } finally {
    await client.end();
  }
}

test();
