import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { uploadImportFile } from '../lib/import/upload.ts';
import { validateImportSession } from '../lib/import/validate.ts';
import { commitImportSession } from '../lib/import/commit.ts';

// Load environment variables
process.loadEnvFile('.env.local');

const locationId = 'd3b07384-d113-4956-a5d6-ec24d36ef5c3'; // Prime Motion Ipoh
const userId = 'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9'; // Super Admin

const DATA_DIR = 'C:/Users/thais/OneDrive/Desktop/OneDrive/Desktop/Axel Health Group/Project/Project_PMI/05. Dashboard/Data/PMI_2026/PMI_202606';

const FILES_TO_IMPORT = [
  { type: 'patients', filename: 'Patients-MedicalMet-13062026080906-From13062026-To13062026.csv' },
  { type: 'appointments', filename: 'Appointments-MedicalMet-13062026080905-From13062026-To13062026.csv' },
  { type: 'invoices', filename: 'Invoices-MedicalMet-13062026080906-From13062026-To13062026.csv' },
  { type: 'invoice_items', filename: 'Invoice items-MedicalMet-13062026080905-From13062026-To13062026.csv' }
];

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function runMigration() {
  console.log('========================================================');
  console.log('STARTING MIGRATION OF JUNE 13, 2026 DATA');
  console.log('========================================================');
  console.log(`Location ID: ${locationId}`);
  console.log(`User ID:     ${userId}`);
  console.log(`Data Dir:    ${DATA_DIR}\n`);

  for (const item of FILES_TO_IMPORT) {
    const filePath = path.join(DATA_DIR, item.filename);
    console.log(`----------------------------------------`);
    console.log(`Processing [${item.type.toUpperCase()}]: ${item.filename}`);

    // 1. Read file
    console.log(`Reading file...`);
    const fileBuffer = await fs.readFile(filePath);

    try {
      // 2. Upload/Ingest
      console.log(`Ingesting into staging_${item.type}...`);
      const uploadResult = await uploadImportFile(locationId, userId, item.filename, fileBuffer, item.type);
      console.log(`✔ Ingested successfully!`);
      console.log(`   - Import Log ID:  ${uploadResult.import_log_id}`);
      console.log(`   - Staged rows:    ${uploadResult.row_count}`);

      // 3. Validate
      console.log(`Running validation...`);
      const validationResult = await validateImportSession(uploadResult.import_log_id);
      console.log(`✔ Validation complete. Status: ${validationResult.status}`);
      console.log(`   - Valid rows:     ${validationResult.valid_count}`);
      console.log(`   - Invalid rows:   ${validationResult.invalid_count}`);

      if (validationResult.status !== 'validated') {
        console.error(`❌ Validation failed for ${item.type}. Retrieve details:`);
        const { data: logData, error: logError } = await supabase
          .from('import_logs')
          .select('error_summary')
          .eq('id', uploadResult.import_log_id)
          .single();
        
        if (!logError && logData) {
          console.error(JSON.stringify(logData.error_summary, null, 2));
        } else {
          console.error('Could not fetch error summary.');
        }
        throw new Error(`Migration stopped due to validation failure on ${item.type}`);
      }

      // 4. Commit
      console.log(`Committing transaction to production table: ${item.type}...`);
      await commitImportSession(uploadResult.import_log_id);
      console.log(`✔ Committed successfully!`);
    } catch (err) {
      if (err.message === 'The uploaded file is empty.') {
        console.log(`⚠ ${item.type.toUpperCase()} file has no data rows (empty/header-only). Skipping...`);
        continue;
      }
      throw err;
    }
  }

  console.log('\n========================================================');
  console.log('🎉 ALL JUNE 13, 2026 FILES SUCCESSFULLY MIGRATED TO SUPABASE! 🎉');
  console.log('========================================================');
}

runMigration().catch(err => {
  console.error('\n❌ Migration failed:', err.message || err);
  process.exitCode = 1;
});
