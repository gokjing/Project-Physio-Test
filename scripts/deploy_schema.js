import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { getDbConfig } from './db_config.js';

const { Client } = pg;

const dbConfig = getDbConfig();

const migrationsDir = path.resolve('supabase/migrations');
const seedFile = path.resolve('supabase/seed.sql');
const commitImportFile = path.resolve('supabase/functions/commit_import.sql');

const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter(filename => filename.endsWith('.sql'))
  .sort();

async function deploy() {
  const client = new Client(dbConfig);
  console.log('Connecting to Supabase PostgreSQL database...');
  
  try {
    await client.connect();
    console.log('Connected successfully!');

    // 1. Run migrations in order
    for (const filename of migrationFiles) {
      const filePath = path.join(migrationsDir, filename);
      console.log(`\n--- Applying Migration: ${filename} ---`);
      
      if (!fs.existsSync(filePath)) {
        throw new Error(`Migration file not found: ${filePath}`);
      }
      
      const sql = fs.readFileSync(filePath, 'utf8');
      
      // ALTER TYPE ... ADD VALUE cannot be executed inside a transaction block in PostgreSQL.
      const useTransaction = !sql.includes('ALTER TYPE') || !sql.includes('ADD VALUE');
      
      if (useTransaction) {
        await client.query('BEGIN');
      }
      try {
        await client.query(sql);
        if (useTransaction) {
          await client.query('COMMIT');
        }
        console.log(`Successfully applied: ${filename}`);
      } catch (err) {
        if (useTransaction) {
          await client.query('ROLLBACK');
        }
        console.error(`Error in migration file ${filename}:`);
        throw err;
      }
    }

    // 2. Run seed data
    console.log(`\n--- Applying Seed Data: ${path.basename(seedFile)} ---`);
    if (fs.existsSync(seedFile)) {
      const seedSql = fs.readFileSync(seedFile, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(seedSql);
        await client.query('COMMIT');
        console.log('Successfully applied seed data!');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error in seed data execution:');
        throw err;
      }
    } else {
      console.log('No seed file found, skipping seed phase.');
    }

    console.log(`\n--- Deploying Function: ${path.basename(commitImportFile)} ---`);
    if (fs.existsSync(commitImportFile)) {
      const functionSql = fs.readFileSync(commitImportFile, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(functionSql);
        await client.query('COMMIT');
        console.log('Successfully deployed commit_import function!');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error deploying commit_import function:');
        throw err;
      }
    } else {
      console.log('No commit_import function file found, skipping function deploy.');
    }

    console.log('\n=============================================');
    console.log('DATABASE DEPLOYMENT & SEEDING COMPLETED SUCCESSFULLY!');
    console.log('=============================================');

    // 3. Verification queries
    console.log('\nRunning sanity check verifications...');
    
    const locationsRes = await client.query('SELECT count(*) FROM locations');
    console.log(`- Locations table has ${locationsRes.rows[0].count} record(s)`);

    const profilesRes = await client.query('SELECT count(*) FROM user_profiles');
    console.log(`- User profiles table has ${profilesRes.rows[0].count} record(s)`);

    const partnersRes = await client.query('SELECT count(*) FROM partners');
    console.log(`- Partners table has ${partnersRes.rows[0].count} record(s)`);

    const employeesRes = await client.query('SELECT count(*) FROM employees');
    console.log(`- Employees table has ${employeesRes.rows[0].count} record(s)`);

    const dailySummaryRes = await client.query('SELECT count(*) FROM mv_daily_summary');
    console.log(`- mv_daily_summary materialized view has ${dailySummaryRes.rows[0].count} row(s)`);

  } catch (error) {
    console.error('\nDeployment failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

deploy();
