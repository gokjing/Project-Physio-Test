import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { parseFile } from '../lib/import/parser.ts';

process.loadEnvFile('.env.local');

const SOURCE_DIR = path.resolve(process.argv[2] || process.env.HISTORICAL_SOURCE_DIR || 'source_data/historical_data');
const FILE_PATTERNS = {
  appointments: /^Appointments-MedicalMet-.*\.csv$/i,
  invoiceItems: /^Invoice items-MedicalMet-.*\.csv$/i,
  invoices: /^Invoices-MedicalMet-.*\.csv$/i,
  patients: /^Patients-MedicalMet-.*\.csv$/i,
};
const BATCH_SIZE = 500;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

async function main() {
  assertEnv();

  const context = await getImportContext();
  const source = await readHistoricalFiles();
  const patientCodes = await getKnownPatientCodes(context.locationId, source.patients);

  await upsertAppointmentReferences(context.locationId, source.appointments);

  const reports = [];
  reports.push(await importFile({
    context,
    file: source.files.patients,
    fileName: source.fileNames.patients,
    mapRow: mapPatient,
    type: 'patients',
    validateRow: validatePatient,
  }));
  reports.push(await importFile({
    context,
    file: source.files.invoices,
    fileName: source.fileNames.invoices,
    filterRow: row => !isArchived(row),
    mapRow: mapInvoice,
    type: 'invoices',
    validateRow: row => validatePatientReference(row, patientCodes, ['invoice_number', 'issued_at']),
  }));
  reports.push(await importFile({
    context,
    file: source.files.invoiceItems,
    fileName: source.fileNames.invoiceItems,
    mapRow: mapInvoiceItem,
    type: 'invoice_items',
    validateRow: row => validatePatientReference(row, patientCodes, ['invoice_number', 'invoice_date', 'name', 'type']),
  }));
  reports.push(await importFile({
    context,
    file: source.files.appointments,
    fileName: source.fileNames.appointments,
    mapRow: mapAppointment,
    type: 'appointments',
    validateRow: row => validatePatientReference(row, patientCodes, ['therapist_code', 'service_code', 'scheduled_at', 'status']),
  }));

  console.log(JSON.stringify({
    context,
    reference_rows: {
      appointment_types: uniqueRows(source.appointments, 'Appointment Type').length,
      practitioners: uniqueRows(source.appointments, 'Practitioner ID').length,
    },
    imports: reports,
  }, null, 2));
}

async function getImportContext() {
  const { data: profile, error } = await supabase
    .from('user_profiles')
    .select('id,location_id,role')
    .eq('role', 'super_admin')
    .limit(1)
    .single();

  if (error || !profile) {
    throw new Error(`Could not resolve the historical import profile: ${error?.message || 'missing super admin profile'}`);
  }

  return {
    locationId: profile.location_id,
    userId: profile.id,
  };
}

async function readHistoricalFiles() {
  const fileNames = await resolveHistoricalFileNames();
  const files = {};
  const rows = {};

  for (const [key, fileName] of Object.entries(fileNames)) {
    const buffer = await fs.readFile(path.join(SOURCE_DIR, fileName));
    files[key] = buffer;
    rows[key] = parseFile(buffer, fileName).rows;
  }

  return { ...rows, fileNames, files };
}

async function resolveHistoricalFileNames() {
  const entries = await fs.readdir(SOURCE_DIR);

  return Object.fromEntries(Object.entries(FILE_PATTERNS).map(([key, pattern]) => {
    const matches = entries.filter(fileName => pattern.test(fileName));
    if (matches.length !== 1) {
      throw new Error(`Expected exactly one ${key} CSV in ${SOURCE_DIR}, found ${matches.length}.`);
    }
    return [key, matches[0]];
  }));
}

async function getKnownPatientCodes(locationId, patientRows) {
  const codes = new Set(patientRows.map(row => text(row['Patient ID'])).filter(Boolean));
  let from = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('patients')
      .select('patient_code')
      .eq('location_id', locationId)
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Could not load existing patient codes: ${error.message}`);
    }

    for (const row of data || []) {
      if (text(row.patient_code)) {
        codes.add(text(row.patient_code));
      }
    }

    if (!data || data.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return codes;
}

async function upsertAppointmentReferences(locationId, appointmentRows) {
  const therapists = uniqueRows(appointmentRows, 'Practitioner ID')
    .map(row => ({
      employee_code: text(row['Practitioner ID']),
      employee_status: 'Active',
      full_name: text(row.Practitioner) || `Practitioner ${text(row['Practitioner ID'])}`,
      location_id: locationId,
      position: null,
      status: 'active',
    }));
  const services = uniqueRows(appointmentRows, 'Appointment Type')
    .map(row => ({
      category: 'Historical appointment',
      default_price: 0,
      location_id: locationId,
      name: text(row['Appointment Type']),
      service_code: text(row['Appointment Type']),
    }));

  await upsertRows('employees', therapists, 'location_id,employee_code');
  await upsertRows('services', services, 'location_id,service_code');
}

async function importFile({
  context,
  file,
  fileName,
  filterRow = () => true,
  mapRow,
  type,
  validateRow,
}) {
  const rawRows = parseFile(file, fileName).rows;
  const sourceRows = rawRows.filter(filterRow);
  const importLogId = crypto.randomUUID();
  const stagingRows = sourceRows.map(sourceRow => {
    const mapped = mapRow(context.locationId, importLogId, sourceRow);
    const errors = validateRow(mapped);
    return {
      ...mapped,
      is_valid: errors.length === 0,
      validation_errors: errors.length ? { historical_import: errors } : null,
    };
  });
  const invalidRows = stagingRows.filter(row => !row.is_valid);

  await uploadRawFile(context.locationId, importLogId, fileName, file);
  await insertRows('import_logs', [{
    detected_type: type,
    error_summary: null,
    file_name: fileName,
    id: importLogId,
    location_id: context.locationId,
    row_count: stagingRows.length,
    status: 'pending',
    user_id: context.userId,
  }]);
  await insertRows(`staging_${type}`, stagingRows);

  if (invalidRows.length) {
    await updateImportLog(importLogId, 'failed', {
      invalid_count: invalidRows.length,
      valid_count: stagingRows.length - invalidRows.length,
      errors: invalidRows.slice(0, 20).map(row => row.validation_errors),
    });
    throw new Error(`${fileName} has ${invalidRows.length} invalid mapped rows. Review import log ${importLogId}.`);
  }

  await updateImportLog(importLogId, 'validated', {
    invalid_count: 0,
    valid_count: stagingRows.length,
    skipped_source_rows: rawRows.length - sourceRows.length,
  });

  const { error: commitError } = await supabase.rpc('commit_import', {
    p_import_log_id: importLogId,
  });
  if (commitError) {
    throw new Error(`Commit failed for ${fileName}: ${commitError.message}`);
  }

  return {
    committed_rows: stagingRows.length,
    import_log_id: importLogId,
    skipped_source_rows: rawRows.length - sourceRows.length,
    source_rows: rawRows.length,
    type,
  };
}

function mapPatient(locationId, importLogId, row) {
  return {
    date_of_birth: date(row['Date of Birth']),
    first_name: text(row.Name),
    gender: text(row.Gender || row.Sex),
    import_log_id: importLogId,
    last_name: text(row.Surname) || 'Unknown',
    location_id: locationId,
    patient_acquired_at: date(row['Created At']),
    patient_code: text(row['Patient ID']),
    phone_number: text(row.PhoneMobile),
    referral_extra_information: text(row['Referral Extra Information']),
    referral_type: text(row['Referral Type']),
    referring_doctor: text(row['Referring Doctor']),
    source_partner_name: null,
  };
}

function mapInvoice(locationId, importLogId, row) {
  return {
    amount: text(row['Invoice Amount']),
    archived: text(row['Archived?']),
    archived_at: date(row['Archived At']),
    business: text(row.Business),
    import_log_id: importLogId,
    invoice_number: text(row['Invoice Number']),
    issue_time: text(row['Issue Time']),
    issued_at: date(row['Issue Date']),
    location_id: locationId,
    patient_code: text(row['Patient ID']),
    status: text(row.Status),
  };
}

function mapInvoiceItem(locationId, importLogId, row) {
  return {
    archived: text(row['Archived?']),
    archived_at: date(row['Archived At']),
    business: text(row.Business),
    import_log_id: importLogId,
    invoice_date: date(row['Invoice Date']),
    invoice_item_code: text(row['Invoice Item ID']),
    invoice_number: text(row['Invoice Number']),
    item_code: text(row['Item Code']),
    location_id: locationId,
    name: text(row.Name),
    patient_code: text(row['Patient ID']),
    practitioner: text(row.Practitioner),
    practitioner_id: text(row['Practitioner ID']),
    quantity: text(row.Quantity),
    total: text(row.Total),
    type: text(row.Type),
    unit_price: text(row['Unit Price']),
  };
}

function mapAppointment(locationId, importLogId, row) {
  return {
    archived: text(row['Archived?']),
    archived_at: date(row['Archived At']),
    cancellation_time: date(row['Cancellation Time']),
    did_not_arrive: text(row['Did Not Arrive']),
    end_at: date(row['End Time']),
    import_log_id: importLogId,
    location_id: locationId,
    patient_arrived: text(row['Patient Arrived']),
    patient_code: text(row['Patient ID']),
    revenue: null,
    scheduled_at: date(row['Start Time']),
    service_code: text(row['Appointment Type']),
    status: appointmentStatus(row),
    therapist_code: text(row['Practitioner ID']),
  };
}

function validatePatient(row) {
  return required(row, ['patient_code', 'first_name', 'last_name']);
}

function validatePatientReference(row, patientCodes, requiredFields) {
  const errors = required(row, ['patient_code', ...requiredFields]);
  if (row.patient_code && !patientCodes.has(row.patient_code)) {
    errors.push(`patient_code ${row.patient_code} is not present in the historical patient file`);
  }
  return errors;
}

function required(row, fields) {
  return fields
    .filter(field => !text(row[field]))
    .map(field => `${field} is required`);
}

function appointmentStatus(row) {
  if (text(row['Cancellation Time'])) return 'cancelled';
  if (isTruthy(row['Did Not Arrive'])) return 'no_show';
  return 'completed';
}

function isArchived(row) {
  return Boolean(text(row['Archived?']) || text(row['Archived At']));
}

function uniqueRows(rows, field) {
  const seen = new Set();
  return rows.filter(row => {
    const key = text(row[field]);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isTruthy(value) {
  return ['1', 'true', 't', 'yes', 'y'].includes(text(value).toLowerCase());
}

function text(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function date(value) {
  const raw = text(value);
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);

  if (!match) return raw || null;

  const [, day, month, year, hour = '00', minute = '00', second = '00'] = match;
  const isoDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  return match[4] ? `${isoDate}T${hour.padStart(2, '0')}:${minute}:${second}` : isoDate;
}

async function uploadRawFile(locationId, importLogId, fileName, buffer) {
  const extension = path.extname(fileName).slice(1) || 'csv';
  const { error } = await supabase.storage
    .from('erp-imports')
    .upload(`${locationId}/${importLogId}.${extension}`, buffer, {
      contentType: extension === 'csv' ? 'text/csv' : 'application/octet-stream',
      upsert: true,
    });

  if (error) {
    throw new Error(`Raw storage upload failed for ${fileName}: ${error.message}`);
  }
}

async function updateImportLog(importLogId, status, errorSummary) {
  const { error } = await supabase
    .from('import_logs')
    .update({ error_summary: errorSummary, status })
    .eq('id', importLogId);
  if (error) {
    throw new Error(`Import log ${importLogId} could not be updated: ${error.message}`);
  }
}

async function insertRows(table, rows) {
  for (let index = 0; index < rows.length; index += BATCH_SIZE) {
    const { error } = await supabase
      .from(table)
      .insert(rows.slice(index, index + BATCH_SIZE));
    if (error) {
      throw new Error(`Insert into ${table} failed at row ${index}: ${error.message}`);
    }
  }
}

async function upsertRows(table, rows, onConflict) {
  for (let index = 0; index < rows.length; index += BATCH_SIZE) {
    const { error } = await supabase
      .from(table)
      .upsert(rows.slice(index, index + BATCH_SIZE), { onConflict });
    if (error) {
      throw new Error(`Upsert into ${table} failed at row ${index}: ${error.message}`);
    }
  }
}

function assertEnv() {
  for (const key of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) {
    if (!process.env[key]) {
      throw new Error(`Missing ${key}.`);
    }
  }
}
