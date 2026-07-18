import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { getDbConfig } from './db_config.js';

const { Client } = pg;

const dbConfig = getDbConfig();

async function deployCommitImport() {
  const client = new Client(dbConfig);
  console.log('Connecting to Supabase PostgreSQL database...');
  
  try {
    await client.connect();
    console.log('Connected successfully!');

    const sqlPath = path.resolve('supabase/functions/commit_import.sql');
    console.log(`Reading SQL file: ${sqlPath}`);
    
    if (!fs.existsSync(sqlPath)) {
      throw new Error(`SQL file not found: ${sqlPath}`);
    }
    
    const sql = fs.readFileSync(sqlPath, 'utf8');
    
    console.log('Deploying commit_import function...');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('COMMIT');
      console.log('Successfully deployed commit_import function!');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('Error deploying function:');
      throw err;
    }
  } catch (error) {
    console.error('\nDeployment failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

deployCommitImport();
