import pg from 'pg';
import { getDbConfig } from './db_config.js';

const { Client } = pg;

const dbConfig = getDbConfig();

async function setupStorage() {
  const client = new Client(dbConfig);
  console.log('Connecting to database to setup storage buckets...');
  
  try {
    await client.connect();
    console.log('Connected successfully!');

    // Insert storage buckets
    console.log('Initializing private storage buckets...');
    
    // crm-documents bucket
    await client.query(`
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('crm-documents', 'crm-documents', false)
      ON CONFLICT (id) DO NOTHING
    `);
    console.log('- Bucket "crm-documents" created or verified.');

    // erp-imports bucket
    await client.query(`
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('erp-imports', 'erp-imports', false)
      ON CONFLICT (id) DO NOTHING
    `);
    console.log('- Bucket "erp-imports" created or verified.');

    // employee-documents bucket
    await client.query(`
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('employee-documents', 'employee-documents', false)
      ON CONFLICT (id) DO NOTHING
    `);
    console.log('- Bucket "employee-documents" created or verified.');

    console.log('Storage buckets initialization completed successfully!');

  } catch (error) {
    console.error('Failed to setup storage buckets:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

setupStorage();
