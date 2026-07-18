import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { getDbConfig } from './db_config.js';

const { Client } = pg;
const dbConfig = getDbConfig();

async function run() {
  const client = new Client(dbConfig);
  console.log('Connecting to database...');
  try {
    await client.connect();
    console.log('Connected!');

    // Check if last_touch_date column already exists on partners
    const checkColumns = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'partners' AND column_name = 'last_touch_date'
    `);
    
    if (checkColumns.rows.length === 0) {
      console.log('Applying migration 028_crm_partner_followups.sql...');
      const sql = fs.readFileSync(path.resolve('supabase/migrations/028_crm_partner_followups.sql'), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('COMMIT');
        console.log('Successfully applied 028_crm_partner_followups.sql!');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('Failed to apply 028_crm_partner_followups.sql:', err);
        throw err;
      }
    } else {
      console.log('Migration 028_crm_partner_followups.sql already applied (last_touch_date exists).');
    }
  } catch (error) {
    console.error('Migration execution failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
