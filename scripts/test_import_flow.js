import pg from 'pg';
import crypto from 'crypto';
import { uploadImportFile } from '../lib/import/upload.js';
import { validateImportSession } from '../lib/import/validate.js';
import { commitImportSession } from '../lib/import/commit.js';
import { getUnresolvedMappings, createMapping, applyMappings } from '../lib/import/mapping.js';
import { getDbConfig } from './db_config.js';

const { Client } = pg;

const dbConfig = getDbConfig();

async function runTests() {
  console.log('========================================================');
  console.log('STARTING INTEGRATION TEST FOR IMPORT PIPELINE');
  console.log('========================================================\n');
  
  const client = new Client(dbConfig);
  await client.connect();
  
  try {
    // 1. Fetch valid Location and User IDs for scope testing
    console.log('Step 1: Retrieving active location and user profile context...');
    const locationRes = await client.query('SELECT id FROM locations LIMIT 1');
    const userRes = await client.query('SELECT id, location_id FROM user_profiles LIMIT 1');
    
    if (locationRes.rows.length === 0 || userRes.rows.length === 0) {
      throw new Error('Database is empty. Please run deploy_schema.js first.');
    }
    
    const testLocationId = locationRes.rows[0].id;
    const testUserId = userRes.rows[0].id;
    console.log(`- Active Location ID: ${testLocationId}`);
    console.log(`- Active User ID:     ${testUserId}\n`);
    
    // Cleanup any leftovers from prior runs
    await client.query("DELETE FROM therapists WHERE therapist_code LIKE 'T-MOCK-%'");
    await client.query("DELETE FROM patients WHERE patient_code = 'P-MOCK-01'");
    await client.query("DELETE FROM services WHERE service_code = 'S-MOCK-01'");
    await client.query("DELETE FROM therapist_mapping WHERE erp_therapist_code = 'T-UNMAPPED-99'");
    await client.query("DELETE FROM service_mapping WHERE erp_service_code = 'S-UNMAPPED-88'");

    // 2. WP-09: Upload & Ingest Therapists (CSV)
    console.log('Step 2: Uploading therapists mock spreadsheet (WP-09)...');
    const therapistCsv = `Therapist Code,Full Name,Specialization,Status
T-MOCK-01,Dr. Jane Miller,Physiotherapy,active
T-MOCK-02,Dr. John Adams,Occupational Therapy,inactive`;
    
    const therapistBuffer = Buffer.from(therapistCsv, 'utf8');
    const therapistUploadResult = await uploadImportFile(testLocationId, testUserId, 'therapists_export.csv', therapistBuffer);
    
    console.log('✔ Ingested successfully into staging_therapists!');
    console.log(`- Import Log ID:  ${therapistUploadResult.import_log_id}`);
    console.log(`- Detected Type:  ${therapistUploadResult.detected_type}`);
    console.log(`- Row Count:      ${therapistUploadResult.row_count}`);
    console.log(`- Preview Rows:   ${JSON.stringify(therapistUploadResult.preview_rows)}\n`);
    
    // 3. WP-10: Validate Therapists Import
    console.log('Step 3: Running Zod and reference validations on therapists staging rows (WP-10)...');
    const therapistValidation = await validateImportSession(therapistUploadResult.import_log_id);
    console.log(`✔ Validation finished! Status: ${therapistValidation.status}`);
    console.log(`- Valid:   ${therapistValidation.valid_count}`);
    console.log(`- Invalid: ${therapistValidation.invalid_count}\n`);
    
    if (therapistValidation.status !== 'validated') {
      throw new Error('Therapists validation should have succeeded!');
    }
    
    // 4. WP-10: Commit Therapists Import
    console.log('Step 4: Executing PostgreSQL transaction commit for therapists (WP-10)...');
    await commitImportSession(therapistUploadResult.import_log_id);
    console.log('✔ Committed successfully!');
    
    // Verify in database
    const dbTherapists = await client.query("SELECT * FROM therapists WHERE therapist_code = 'T-MOCK-01' AND location_id = $1", [testLocationId]);
    console.log(`- Dr. Jane Miller exists in production: ${dbTherapists.rows.length === 1}`);
    
    // Verify auto-created mapping
    const dbTherapistMapping = await client.query("SELECT * FROM therapist_mapping WHERE erp_therapist_code = 'T-MOCK-01' AND location_id = $1", [testLocationId]);
    console.log(`- Therapist mapping auto-created:       ${dbTherapistMapping.rows.length === 1}\n`);
    
    if (dbTherapists.rows.length !== 1 || dbTherapistMapping.rows.length !== 1) {
      throw new Error('Therapist insertion or auto-mapping verification failed!');
    }

    // 5. Test Mapping Flow (WP-14): Upload Appointments with Unmapped codes
    console.log('Step 5: Uploading appointments with unmapped references to test Mapping Flow (WP-14)...');
    const appointmentCsv = `Patient Code,Therapist Code,Service Code,Scheduled At,Status,Revenue
P-MOCK-01,T-UNMAPPED-99,S-UNMAPPED-88,2026-05-20T10:00:00Z,completed,150.00`;
    
    const appointmentBuffer = Buffer.from(appointmentCsv, 'utf8');
    const appointmentUploadResult = await uploadImportFile(testLocationId, testUserId, 'appointments_export.csv', appointmentBuffer);
    
    console.log(`- Appointment Import Log ID: ${appointmentUploadResult.import_log_id}\n`);
    
    // 6. Validate Appointments (Should fail due to unmapped codes and non-existent patient)
    console.log('Step 6: Running validation on appointments staging (Expect failure)...');
    const appointmentValidation = await validateImportSession(appointmentUploadResult.import_log_id);
    console.log(`✔ Validation finished! Status: ${appointmentValidation.status}`);
    console.log(`- Valid:   ${appointmentValidation.valid_count}`);
    console.log(`- Invalid: ${appointmentValidation.invalid_count}\n`);
    
    if (appointmentValidation.status !== 'failed') {
      throw new Error('Appointments validation should have failed!');
    }
    
    // 7. Retrieve Unresolved Mappings
    console.log('Step 7: Retrieving unresolved references for the appointment import (WP-14)...');
    const unresolvedResult = await getUnresolvedMappings(testLocationId, appointmentUploadResult.import_log_id);
    console.log(`✔ Unresolved mappings detected: ${JSON.stringify(unresolvedResult.unresolved)}\n`);
    
    const hasUnresolvedPatient = unresolvedResult.unresolved.patients?.includes('P-MOCK-01');
    const hasUnresolvedTherapist = unresolvedResult.unresolved.therapists?.includes('T-UNMAPPED-99');
    const hasUnresolvedService = unresolvedResult.unresolved.services?.includes('S-UNMAPPED-88');
    
    if (!hasUnresolvedPatient || !hasUnresolvedTherapist || !hasUnresolvedService) {
      throw new Error('Failed to detect all unresolved codes!');
    }
    
    // 8. Resolve References (Register patient in production and create therapist/service mappings)
    console.log('Step 8: Resolving references by inserting patient and creating mappings (WP-14)...');
    
    // Create patient
    console.log('- Creating Patient P-MOCK-01 in production...');
    await client.query(
      "INSERT INTO patients (location_id, patient_code, first_name, last_name, gender, created_at) VALUES ($1, 'P-MOCK-01', 'John', 'Doe', 'Male', now())",
      [testLocationId]
    );
    
    // Map T-UNMAPPED-99 to existing T-MOCK-01 (Dr. Jane Miller)
    const therapistId = dbTherapists.rows[0].id;
    console.log(`- Mapping T-UNMAPPED-99 to Therapist Dr. Jane Miller (ID: ${therapistId})...`);
    await createMapping(testLocationId, {
      type: 'therapist',
      erp_code: 'T-UNMAPPED-99',
      internal_id: therapistId
    });
    
    // Create service S-MOCK-01 in production
    console.log('- Creating Service S-MOCK-01 in production...');
    const serviceInsert = await client.query(
      "INSERT INTO services (location_id, service_code, name, category, default_price, created_at) VALUES ($1, 'S-MOCK-01', 'Standard Physiotherapy', 'Physical', 120.00, now()) RETURNING id",
      [testLocationId]
    );
    const serviceId = serviceInsert.rows[0].id;
    
    // Map S-UNMAPPED-88 to S-MOCK-01
    console.log(`- Mapping S-UNMAPPED-88 to Service S-MOCK-01 (ID: ${serviceId})...`);
    await createMapping(testLocationId, {
      type: 'service',
      erp_code: 'S-UNMAPPED-88',
      internal_id: serviceId
    });
    console.log('✔ References resolved successfully!\n');
    
    // 9. Re-run validation (Apply Mappings check)
    console.log('Step 9: Applying mappings and re-validating staging appointments...');
    const appointmentRevalidation = await applyMappings(testLocationId, appointmentUploadResult.import_log_id);
    console.log(`✔ Re-validation finished! Status: ${appointmentRevalidation.status}`);
    console.log(`- Valid:   ${appointmentRevalidation.valid_count}`);
    console.log(`- Invalid: ${appointmentRevalidation.invalid_count}\n`);
    
    if (appointmentRevalidation.status !== 'validated') {
      throw new Error('Re-validation failed! All mapping errors should have cleared.');
    }
    
    // 10. Commit Appointments
    console.log('Step 10: Committing validated appointment import session to production...');
    await commitImportSession(appointmentUploadResult.import_log_id);
    console.log('✔ Committed successfully!');
    
    // Verify in database
    const dbAppointments = await client.query("SELECT * FROM appointments WHERE import_log_id = $1 AND location_id = $2", [appointmentUploadResult.import_log_id, testLocationId]);
    console.log(`- Count of committed appointments in DB: ${dbAppointments.rows.length}`);
    
    if (dbAppointments.rows.length !== 1) {
      throw new Error('Appointment commitment verification failed!');
    }
    
    console.log('\n========================================================');
    console.log('ALL INTEGRATION TESTS PASSED SUCCESSFULLY! 🎉');
    console.log('========================================================');
    
  } catch (err) {
    console.error('\n❌ INTEGRATION TEST FAILED WITH ERROR:', err);
    process.exit(1);
  } finally {
    // Teardown test artifacts to leave clean DB state
    console.log('\nTearing down test artifacts...');
    await client.query("DELETE FROM appointments WHERE scheduled_at = '2026-05-20 10:00:00+00'");
    await client.query("DELETE FROM therapists WHERE therapist_code LIKE 'T-MOCK-%'");
    await client.query("DELETE FROM patients WHERE patient_code = 'P-MOCK-01'");
    await client.query("DELETE FROM services WHERE service_code = 'S-MOCK-01'");
    await client.query("DELETE FROM therapist_mapping WHERE erp_therapist_code = 'T-UNMAPPED-99'");
    await client.query("DELETE FROM service_mapping WHERE erp_service_code = 'S-UNMAPPED-88'");
    console.log('Teardown complete.');
    
    await client.end();
  }
}

runTests();
