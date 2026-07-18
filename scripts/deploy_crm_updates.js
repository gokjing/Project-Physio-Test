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

    // Check if commission_rate column already exists on partners
    const checkColumns = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'partners' AND column_name IN ('commission_rate', 'referral_id', 'referred_name', 'partner_category')
    `);
    const existingCols = checkColumns.rows.map(r => r.column_name);
    console.log('Existing custom columns on partners:', existingCols);

    // Apply 026_crm_streamline.sql if commission_rate is missing
    if (!existingCols.includes('commission_rate')) {
      console.log('Applying migration 026_crm_streamline.sql...');
      const sql = fs.readFileSync(path.resolve('supabase/migrations/026_crm_streamline.sql'), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('COMMIT');
        console.log('Successfully applied 026_crm_streamline.sql!');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('Failed to apply 026_crm_streamline.sql:', err);
        throw err;
      }
    } else {
      console.log('Migration 026_crm_streamline.sql already applied (commission_rate exists).');
    }

    // Apply 027_crm_referral_id.sql if referral_id or referred_name is missing
    if (!existingCols.includes('referral_id') || !existingCols.includes('referred_name') || !existingCols.includes('partner_category')) {
      console.log('Applying migration 027_crm_referral_id.sql...');
      const sql = fs.readFileSync(path.resolve('supabase/migrations/027_crm_referral_id.sql'), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('COMMIT');
        console.log('Successfully applied 027_crm_referral_id.sql!');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('Failed to apply 027_crm_referral_id.sql:', err);
        throw err;
      }
    } else {
      console.log('Migration 027_crm_referral_id.sql already applied.');
    }

    // Verify partners table columns
    const columnsRes = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'partners'
      ORDER BY ordinal_position
    `);
    console.log('\n--- Final Partners Table Columns ---');
    columnsRes.rows.forEach(col => {
      console.log(`- ${col.column_name}: ${col.data_type}`);
    });

  } catch (error) {
    console.error('Migration execution failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
