import assert from 'node:assert';
import pg from 'pg';
import { getDbConfig } from './db_config.js';

const { Client } = pg;
const BASE_URL = 'http://127.0.0.1:3000';
const MOCK_USER_ID = 'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9'; // Super Admin seed user

const dbConfig = getDbConfig();

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'x-mock-user-id': MOCK_USER_ID,
    ...options.headers,
  };
  
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (err) {
    console.error(`Failed to parse JSON response from ${path}:`, text);
    throw err;
  }

  return {
    status: response.status,
    data: json?.data,
    meta: json?.meta,
    error: json?.error,
  };
}

async function runTests() {
  console.log('========================================================');
  console.log('STARTING ENDPOINT INTEGRATION TEST FOR IMPORT PIPELINE');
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
    console.log(`- Active Location ID: ${testLocationId}\n`);
    
    // Cleanup any leftovers from prior runs
    console.log('Cleaning up database leftovers from prior runs...');
    await client.query("DELETE FROM appointments WHERE scheduled_at = '2026-05-20 10:00:00+00'");
    await client.query("DELETE FROM therapists WHERE therapist_code LIKE 'T-MOCK-%'");
    await client.query("DELETE FROM patients WHERE patient_code = 'P-MOCK-01'");
    await client.query("DELETE FROM services WHERE service_code = 'S-MOCK-01'");
    await client.query("DELETE FROM therapist_mapping WHERE erp_therapist_code = 'T-UNMAPPED-99'");
    await client.query("DELETE FROM service_mapping WHERE erp_service_code = 'S-UNMAPPED-88'");
    console.log('✔ Cleanup complete!\n');

    // ==========================================
    // 2. WP-09: Upload & Ingest Therapists (CSV)
    // ==========================================
    console.log('Step 2: Uploading therapists mock spreadsheet via API POST /api/import/upload (WP-09)...');
    const therapistCsv = `Therapist Code,Full Name,Specialization,Status
T-MOCK-01,Dr. Jane Miller,Physiotherapy,active
T-MOCK-02,Dr. John Adams,Occupational Therapy,inactive`;
    
    const formData = new FormData();
    const blob = new Blob([therapistCsv], { type: 'text/csv' });
    formData.append('file', blob, 'therapists_export.csv');
    formData.append('location_id', testLocationId);

    const uploadRes = await request('/api/import/upload', {
      method: 'POST',
      body: formData,
    });

    assert.strictEqual(uploadRes.status, 200, 'Expected 200 OK for file upload');
    assert.ok(uploadRes.data.import_log_id, 'Expected import_log_id to be returned');
    assert.strictEqual(uploadRes.data.detected_type, 'therapists', 'Expected detected type to be therapists');
    assert.strictEqual(uploadRes.data.row_count, 2, 'Expected row count to be 2');
    
    const therapistLogId = uploadRes.data.import_log_id;
    console.log(`✔ Ingested successfully into staging_therapists!`);
    console.log(`- Import Log ID:  ${therapistLogId}`);
    console.log(`- Detected Type:  ${uploadRes.data.detected_type}`);
    console.log(`- Preview Rows:   ${JSON.stringify(uploadRes.data.preview_rows)}\n`);

    // ==========================================
    // 3. WP-09: Preview Staging
    // ==========================================
    console.log('Step 3: Previewing staging rows via API GET /api/import/preview (WP-09)...');
    const previewRes = await request(`/api/import/preview?import_log_id=${therapistLogId}&limit=5`);
    
    assert.strictEqual(previewRes.status, 200, 'Expected 200 OK for preview');
    assert.ok(Array.isArray(previewRes.data), 'Expected staging records to be returned');
    assert.strictEqual(previewRes.data.length, 2, 'Expected 2 staging records');
    assert.strictEqual(previewRes.data[0].therapist_code, 'T-MOCK-01', 'Expected first code to match');
    console.log('✔ Staging preview successfully verified!\n');

    // ==========================================
    // 4. WP-10: Validate Therapists Import
    // ==========================================
    console.log('Step 4: Validating therapists import via API POST /api/import/validate (WP-10)...');
    const validateRes = await request('/api/import/validate', {
      method: 'POST',
      body: JSON.stringify({ import_log_id: therapistLogId })
    });

    assert.strictEqual(validateRes.status, 200, 'Expected 200 OK for validation');
    assert.strictEqual(validateRes.data.status, 'validated', 'Expected status to be validated');
    assert.strictEqual(validateRes.data.valid_count, 2, 'Expected 2 valid records');
    assert.strictEqual(validateRes.data.invalid_count, 0, 'Expected 0 invalid records');
    console.log('✔ Validation finished! Status: validated\n');

    // ==========================================
    // 5. WP-10: Commit Therapists Import
    // ==========================================
    console.log('Step 5: Committing therapists import via API POST /api/import/commit (WP-10)...');
    const commitRes = await request('/api/import/commit', {
      method: 'POST',
      body: JSON.stringify({ import_log_id: therapistLogId })
    });

    assert.strictEqual(commitRes.status, 200, 'Expected 200 OK for commit');
    assert.strictEqual(commitRes.data.success, true, 'Expected success flag to be true');
    console.log('✔ Committed successfully!');

    // Verify in database
    const dbTherapists = await client.query("SELECT id, therapist_code, full_name FROM therapists WHERE therapist_code = 'T-MOCK-01' AND location_id = $1", [testLocationId]);
    assert.strictEqual(dbTherapists.rows.length, 1, 'Dr. Jane Miller should be created in the therapists table');
    console.log(`- Dr. Jane Miller exists in production: true`);

    const dbTherapistMapping = await client.query("SELECT * FROM therapist_mapping WHERE erp_therapist_code = 'T-MOCK-01' AND location_id = $1", [testLocationId]);
    assert.strictEqual(dbTherapistMapping.rows.length, 1, 'Therapist mapping should be auto-created');
    console.log(`- Therapist mapping auto-created:       true\n`);

    const therapistId = dbTherapists.rows[0].id;

    // ==========================================
    // 6. Test Mapping Flow (WP-14): Ingest Appointments with Unmapped Codes
    // ==========================================
    console.log('Step 6: Uploading appointments with unmapped references to test Mapping Flow (WP-14)...');
    const appointmentCsv = `Patient Code,Therapist Code,Service Code,Scheduled At,Status,Revenue
P-MOCK-01,T-UNMAPPED-99,S-UNMAPPED-88,2026-05-20T10:00:00Z,completed,150.00`;
    
    const appFormData = new FormData();
    const appBlob = new Blob([appointmentCsv], { type: 'text/csv' });
    appFormData.append('file', appBlob, 'appointments_export.csv');
    appFormData.append('location_id', testLocationId);

    const appUploadRes = await request('/api/import/upload', {
      method: 'POST',
      body: appFormData,
    });

    assert.strictEqual(appUploadRes.status, 200, 'Expected 200 OK');
    const appLogId = appUploadRes.data.import_log_id;
    console.log(`- Appointment Import Log ID: ${appLogId}\n`);

    // ==========================================
    // 7. Validate Appointments (Expect Failure)
    // ==========================================
    console.log('Step 7: Validating appointments import (Expect failure due to unmapped codes)...');
    const appValidateRes = await request('/api/import/validate', {
      method: 'POST',
      body: JSON.stringify({ import_log_id: appLogId })
    });

    assert.strictEqual(appValidateRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(appValidateRes.data.status, 'failed', 'Expected validation status to be failed');
    assert.strictEqual(appValidateRes.data.valid_count, 0, 'Expected 0 valid records');
    assert.strictEqual(appValidateRes.data.invalid_count, 1, 'Expected 1 invalid record');
    console.log('✔ Validation finished! Status: failed (as expected)\n');

    // ==========================================
    // 8. Retrieve Unresolved Mappings
    // ==========================================
    console.log('Step 8: Scanning and retrieving unresolved references via API GET /api/import/mapping/unresolved (WP-14)...');
    const unresolvedRes = await request(`/api/import/mapping/unresolved?import_log_id=${appLogId}`);
    
    assert.strictEqual(unresolvedRes.status, 200, 'Expected 200 OK');
    assert.ok(unresolvedRes.data.unresolved, 'Expected unresolved object to exist');
    console.log(`- Unresolved mappings detected: ${JSON.stringify(unresolvedRes.data.unresolved)}`);

    const hasUnresolvedPatient = unresolvedRes.data.unresolved.patients?.includes('P-MOCK-01');
    const hasUnresolvedTherapist = unresolvedRes.data.unresolved.therapists?.includes('T-UNMAPPED-99');
    const hasUnresolvedService = unresolvedRes.data.unresolved.services?.includes('S-UNMAPPED-88');

    assert.ok(hasUnresolvedPatient, 'Should detect P-MOCK-01 as unresolved');
    assert.ok(hasUnresolvedTherapist, 'Should detect T-UNMAPPED-99 as unresolved');
    assert.ok(hasUnresolvedService, 'Should detect S-UNMAPPED-88 as unresolved');
    console.log('✔ Unresolved codes validation succeeded!\n');

    // ==========================================
    // 9. Resolve References (Insert patient/service and create mappings)
    // ==========================================
    console.log('Step 9: Resolving references by inserting data and submitting mappings (WP-14)...');
    
    // Register Patient P-MOCK-01
    console.log('- Creating Patient P-MOCK-01 in production DB...');
    await client.query(
      "INSERT INTO patients (location_id, patient_code, first_name, last_name, gender, created_at) VALUES ($1, 'P-MOCK-01', 'John', 'Doe', 'Male', now())",
      [testLocationId]
    );

    // Create Service S-MOCK-01 in production
    console.log('- Creating Service S-MOCK-01 in production DB...');
    const serviceInsert = await client.query(
      "INSERT INTO services (location_id, service_code, name, category, default_price, created_at) VALUES ($1, 'S-MOCK-01', 'Standard Physiotherapy', 'Physical', 120.00, now()) RETURNING id",
      [testLocationId]
    );
    const serviceId = serviceInsert.rows[0].id;

    // Submit therapist mapping via API and trigger auto-revalidation
    console.log(`- Posting Therapist mapping (T-UNMAPPED-99 -> Dr. Jane Miller)...`);
    const mapTherapistRes = await request('/api/import/mapping', {
      method: 'POST',
      body: JSON.stringify({
        type: 'therapist',
        erp_code: 'T-UNMAPPED-99',
        internal_id: therapistId
      })
    });
    assert.strictEqual(mapTherapistRes.status, 201, 'Expected 201 Created for mapping');

    // Submit service mapping via API and trigger auto-revalidation by passing import_log_id
    console.log(`- Posting Service mapping (S-UNMAPPED-88 -> Standard Physiotherapy) with auto-revalidate...`);
    const mapServiceRes = await request(`/api/import/mapping?import_log_id=${appLogId}`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'service',
        erp_code: 'S-UNMAPPED-88',
        internal_id: serviceId
      })
    });
    
    assert.strictEqual(mapServiceRes.status, 201, 'Expected 201 Created for mapping');
    assert.ok(mapServiceRes.data.validation_summary, 'Expected validation summary from auto-revalidate to be returned');
    console.log(`✔ Mapping created successfully! Re-validation results:`);
    console.log(`- Status:  ${mapServiceRes.data.validation_summary.status}`);
    console.log(`- Valid:   ${mapServiceRes.data.validation_summary.valid_count}`);
    console.log(`- Invalid: ${mapServiceRes.data.validation_summary.invalid_count}\n`);

    assert.strictEqual(mapServiceRes.data.validation_summary.status, 'validated', 'Expected auto-revalidation to clear all errors and validate the session');

    // ==========================================
    // 10. Commit Appointments
    // ==========================================
    console.log('Step 10: Committing validated appointment import session to production...');
    const appCommitRes = await request('/api/import/commit', {
      method: 'POST',
      body: JSON.stringify({ import_log_id: appLogId })
    });

    assert.strictEqual(appCommitRes.status, 200, 'Expected 200 OK');
    assert.strictEqual(appCommitRes.data.success, true, 'Expected success flag to be true');
    console.log('✔ Committed successfully!');

    // Verify appointment was inserted correctly in DB
    const dbAppointments = await client.query("SELECT * FROM appointments WHERE import_log_id = $1 AND location_id = $2", [appLogId, testLocationId]);
    assert.strictEqual(dbAppointments.rows.length, 1, 'Appointment should be present in the database');
    console.log(`- Count of committed appointments in DB: 1\n`);

    // ==========================================
    // 11. Retrieve History Logs
    // ==========================================
    console.log('Step 11: Retrieving historical import logs via GET /api/import/logs (WP-10)...');
    const logsRes = await request('/api/import/logs?limit=5');
    
    assert.strictEqual(logsRes.status, 200, 'Expected 200 OK for logs');
    assert.ok(Array.isArray(logsRes.data), 'Expected logs data to be an array');
    
    const therapistLogRecord = logsRes.data.find(l => l.id === therapistLogId);
    const appointmentLogRecord = logsRes.data.find(l => l.id === appLogId);
    
    assert.ok(therapistLogRecord, 'Expected therapist import log in historical logs list');
    assert.strictEqual(therapistLogRecord.status, 'committed', 'Expected therapist import log status to be committed');
    assert.ok(appointmentLogRecord, 'Expected appointment import log in historical logs list');
    assert.strictEqual(appointmentLogRecord.status, 'committed', 'Expected appointment import log status to be committed');
    console.log('✔ Historical logs successfully verified!\n');

    console.log('========================================================');
    console.log('🎉 ALL IMPORT PIPELINE API ENDPOINT INTEGRATION TESTS PASSED SUCCESSFULLY! 🎉');
    console.log('========================================================');

  } catch (err) {
    console.error('\n❌ ENDPOINT INTEGRATION TEST FAILED:', err);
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
