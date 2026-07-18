import pg from 'pg';
const { Client } = pg;
import fs from 'fs';
import path from 'path';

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

// Build standard db connection using the Supabase URL or postgres direct
// Let's connect using pg client, wait do we have direct connection URL?
// Oh wait, inscripts/db_config.js how does it get db config?
import { getDbConfig } from './db_config.js';
const dbConfig = getDbConfig();

async function run() {
  const client = new Client(dbConfig);
  await client.connect();
  console.log('Connected to PG!');

  const columns = await client.query(`
    SELECT column_name 
    FROM information_schema.columns 
    WHERE table_name = 'staging_patients'
    ORDER BY column_name
  `);
  console.log('\n--- Columns of staging_patients ---');
  columns.rows.forEach(r => console.log(`- ${r.column_name}`));

  await client.end();

}

run().catch(console.error);
