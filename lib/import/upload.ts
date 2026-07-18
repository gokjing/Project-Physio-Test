import crypto from 'crypto';
import { createAdminClient } from '../supabase/server';
import { detectImportType, ImportType } from './detector';
import { parseFile } from './parser';

export interface UploadResult {
  import_log_id: string;
  detected_type: ImportType;
  columns: string[];
  row_count: number;
  preview_rows: any[];
}

// Case-insensitive alias list to map messy ERP column names to staging columns
const ALIASES: Record<string, string[]> = {
  patient_code: ['patient_code', 'patient code', 'patient_id', 'patient id', 'ic_number', 'ic number', 'patient_no', 'patient no', 'patientcode', 'patientid', 'icnumber'],
  patient_no: ['patient_no', 'patient no', 'patient_no.', 'patient no.', 'patient number', 'patient_number', 'patientnumber'],
  phone_number: ['patients.PhoneMobile', 'patients phonemobile', 'phonemobile', 'phone mobile', 'phonenumber', 'phone number', 'phone_number', 'phone', 'mobile', 'mobile number', 'mobile_number'],
  first_name: ['first_name', 'first name', 'fname', 'given name', 'firstname', 'name'],
  last_name: ['last_name', 'last name', 'lname', 'surname', 'lastname'],
  date_of_birth: ['date_of_birth', 'date of birth', 'dob', 'birth_date', 'birth date', 'dateofbirth', 'birthdate'],
  gender: ['gender', 'sex'],
  patient_acquired_at: ['patient_acquired_at', 'patient acquired at', 'acquired_at', 'acquired at', 'created_at', 'created at', 'created'],
  source_partner_name: ['source_partner_name', 'source partner name', 'partner', 'partner_name', 'partner name', 'partnername', 'source_partner'],
  referral_type: ['referral_type', 'referral type', 'referraltype'],
  referral_extra_information: ['referral_extra_information', 'referral extra information', 'referralextrainformation'],
  referring_doctor: ['referring_doctor', 'referring doctor', 'referringdoctor'],
  
  therapist_code: ['therapist_code', 'therapist code', 'therapist_id', 'therapist id', 'practitioner_id', 'practitioner id', 'code', 'therapist_no', 'therapist no', 'therapistcode', 'therapistid', 'practitionerid'],
  full_name: ['full_name', 'full name', 'name', 'therapist_name', 'therapist name', 'fullname', 'therapistname'],
  specialization: ['specialization', 'specialisation', 'specialty', 'dept', 'department', 'specialise'],
  status: ['status', 'state'],
  
  service_code: ['service_code', 'service code', 'service_id', 'service id', 'appointment_type', 'appointment type', 'code', 'service_no', 'service no', 'servicecode', 'serviceid', 'appointmenttype'],
  name: ['name', 'service_name', 'service name', 'servicename'],
  category: ['category', 'cat', 'type', 'service_category', 'service category'],
  default_price: ['default_price', 'default price', 'price', 'rate', 'amount', 'defaultprice'],
  
  scheduled_at: ['scheduled_at', 'scheduled at', 'date', 'datetime', 'appointment_date', 'appointment date', 'start_time', 'start time', 'time', 'scheduled', 'scheduledat', 'appointmentdate', 'starttime'],
  end_at: ['end_at', 'end at', 'end_time', 'end time', 'appointment_end', 'appointment end', 'endtime'],
  patient_arrived: ['patient_arrived', 'patient arrived', 'patientarrived'],
  did_not_arrive: ['did_not_arrive', 'did not arrive', 'didnotarrive'],
  cancellation_time: ['cancellation_time', 'cancellation time', 'cancellationtime'],
  archived: ['archived', 'archived?', 'is_archived', 'is archived'],
  archived_at: ['archived_at', 'archived at', 'archivedat'],
  revenue: ['revenue', 'amount', 'price', 'cost', 'total'],
  
  invoice_number: ['invoice_number', 'invoice number', 'invoice_no', 'invoice no', 'number', 'inv_no', 'inv no', 'invoicenumber', 'invoiceno'],
  amount: ['amount', 'total', 'value', 'invoice_amount', 'invoice amount', 'price', 'invoiceamount'],
  issued_at: ['issued_at', 'issued at', 'issue_date', 'issue date', 'invoice_date', 'invoice date', 'date', 'issued', 'issuedat', 'issuedate', 'invoicedate'],
  issue_time: ['issue_time', 'issue time', 'issuetime'],
  business: ['business', 'location', 'branch'],
  payments_applied: ['payments_applied', 'payments applied', 'paymentsapplied'],

  invoice_item_code: ['invoice_item_code', 'invoice item code', 'invoice_item_id', 'invoice item id', 'invoiceitemid'],
  invoice_date: ['invoice_date', 'invoice date', 'invoicedate'],
  item_code: ['item_code', 'item code', 'itemcode'],
  type: ['type', 'item_type', 'item type', 'itemtype'],
  unit_price: ['unit_price', 'unit price', 'unitprice'],
  quantity: ['quantity', 'qty'],
  total: ['total', 'total_amount', 'total amount', 'amount'],
  practitioner_id: ['practitioner_id', 'practitioner id', 'practitionerid'],
  practitioner: ['practitioner', 'practitioner_name', 'practitioner name'],
  
  amount_paid: ['amount_paid', 'amount paid', 'paid', 'payment_amount', 'payment amount', 'amount', 'amountpaid', 'paymentamount'],
  payment_method: ['payment_method', 'payment method', 'method', 'type', 'paymentmethod'],
  paid_at: ['paid_at', 'paid at', 'payment_date', 'payment date', 'date', 'paid', 'paidat', 'paymentdate'],

  package_usage_id: ['package_usage_id', 'package usage id', 'package_used_id', 'package used id', 'packageusageid', 'packageusedid'],
  package_usage: ['package_usage', 'package usage', 'items', 'usage', 'package items'],
  package_id: ['package_id', 'package id', 'packageid'],
  package_name: ['package_name', 'package name', 'packagename'],
  package_price: ['package_price', 'package price', 'packageprice'],
  patient_full_name: ['patient_full_name', 'patient full name', 'full name', 'patient name', 'patient_fullname', 'patientfullname'],
  patient_first_name: ['patient_first_name', 'patient first name', 'first name', 'patient firstname'],
  patient_last_name: ['patient_last_name', 'patient last name', 'last name', 'patient lastname'],
  expired: ['expired', 'is_expired', 'is expired'],
  package_purchased: ['package_purchased', 'package purchased', 'packagepurchased'],
  used: ['used', 'sessions used', 'sessions_used'],
  remaining: ['remaining', 'sessions remaining', 'sessions_remaining'],
  purchased_at: ['purchased_at', 'purchased at', 'purchasedat'],
  transferred_at: ['transferred_at', 'transferred at', 'transferredat'],
  expired_at: ['expired_at', 'expired at', 'expiredat'],
  invoice_id_raw: ['invoice_id', 'invoice id', 'erp_invoice_id', 'erp invoice id'],
  appointment_date: ['appointment_date', 'appointment date', 'appointmentdate']
};

const FIELDS_FOR_TYPE: Record<ImportType, string[]> = {
  patients: ['patient_code', 'patient_no', 'phone_number', 'first_name', 'last_name', 'date_of_birth', 'gender', 'patient_acquired_at', 'source_partner_name', 'referral_type', 'referral_extra_information', 'referring_doctor', 'archived', 'archived_at'],
  therapists: ['therapist_code', 'full_name', 'specialization', 'status'],
  services: ['service_code', 'name', 'category', 'default_price'],
  appointments: ['patient_code', 'therapist_code', 'service_code', 'scheduled_at', 'end_at', 'status', 'patient_arrived', 'did_not_arrive', 'cancellation_time', 'archived', 'archived_at', 'revenue'],
  invoice_items: ['invoice_item_code', 'invoice_number', 'invoice_date', 'patient_code', 'item_code', 'name', 'type', 'unit_price', 'quantity', 'total', 'practitioner_id', 'practitioner', 'business', 'archived', 'archived_at'],
  invoices: ['patient_code', 'invoice_number', 'amount', 'issued_at', 'issue_time', 'business', 'status', 'archived', 'archived_at'],
  payments: ['invoice_number', 'amount_paid', 'payment_method', 'paid_at'],
  package_usages: ['package_usage_id', 'package_usage', 'package_id', 'package_name', 'package_price', 'patient_code', 'patient_full_name', 'patient_first_name', 'patient_last_name', 'expired', 'package_purchased', 'quantity', 'used', 'remaining', 'purchased_at', 'transferred_at', 'expired_at', 'invoice_id_raw', 'invoice_number', 'appointment_date', 'practitioner', 'business', 'archived', 'archived_at']
};

/**
 * Searches a row's keys case-insensitively using predefined aliases to find the matching value.
 */
function findValueByAliases(row: Record<string, string>, field: string): string {
  const aliases = ALIASES[field];
  if (!aliases) return '';
  
  // Look for predefined aliases
  for (const key of Object.keys(row)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const alias of aliases) {
      const normalizedAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalizedKey === normalizedAlias) {
        return row[key] || '';
      }
    }
  }
  
  // Fallback: look for direct case-insensitive match
  for (const key of Object.keys(row)) {
    if (key.toLowerCase().trim() === field.toLowerCase()) {
      return row[key] || '';
    }
  }
  
  return '';
}

const IMPORT_DATE_FIELDS = new Set([
  'archived_at',
  'cancellation_time',
  'date_of_birth',
  'end_at',
  'invoice_date',
  'issued_at',
  'paid_at',
  'patient_acquired_at',
  'scheduled_at',
  'appointment_date',
  'expired_at',
  'purchased_at',
  'transferred_at',
]);

function normalizeImportedValue(type: ImportType, row: Record<string, string>, field: string, rawValue: string) {
  if (type === 'appointments' && field === 'status' && !rawValue) {
    return deriveAppointmentStatus(row);
  }

  if (IMPORT_DATE_FIELDS.has(field)) {
    return normalizeErpDate(rawValue);
  }

  return rawValue;
}

function deriveAppointmentStatus(row: Record<string, string>) {
  const cancellationTime = findValueByAliases(row, 'cancellation_time');
  const didNotArrive = findValueByAliases(row, 'did_not_arrive');

  if (cancellationTime) {
    return 'cancelled';
  }

  if (isTruthyErpValue(didNotArrive)) {
    return 'no_show';
  }

  // Historical exports do not carry the dashboard status column. Completion
  // analytics still use arrived/cancelled flags after commit.
  return 'completed';
}

function isTruthyErpValue(value: string) {
  return ['1', 'true', 't', 'yes', 'y'].includes(value.toLowerCase().trim());
}

function normalizeErpDate(value: string) {
  const trimmed = value.trim();
  const dayFirst = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);

  if (!dayFirst) {
    return trimmed;
  }

  const [, day, month, year, hour = '00', minute = '00', second = '00'] = dayFirst;
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;

  if (!dayFirst[4]) {
    return date;
  }

  return `${date}T${hour.padStart(2, '0')}:${minute}:${second}`;
}

/**
 * Ingests an uploaded ERP file into the Supabase database.
 */
export async function uploadImportFile(
  locationId: string,
  userId: string | null,
  filename: string,
  buffer: Buffer,
  detectedTypeOverride?: ImportType
): Promise<UploadResult> {
  // 1. Detect import type
  const detectedType = detectedTypeOverride || detectImportType(filename);
  
  // 2. Parse file content
  const { columns, rows } = parseFile(buffer, filename);
  
  if (rows.length === 0) {
    throw new Error('The uploaded file is empty.');
  }

  const fields = FIELDS_FOR_TYPE[detectedType];
  const rowsToImport = fields.includes('archived')
    ? rows.filter(row => !hasArchivedMarker(row))
    : rows;

  if (rowsToImport.length === 0) {
    throw new Error('No active rows were found. Rows are only imported when Archived? is blank.');
  }
  
  // 3. Initialize Supabase Admin Client
  const supabase = createAdminClient();
  
  // 4. Generate UUID for import_log_id
  const importLogId = crypto.randomUUID();
  
  // 5. Upload raw file to private Supabase Storage
  const fileExtension = filename.split('.').pop() || '';
  const storagePath = `${locationId}/${importLogId}.${fileExtension}`;
  
  const { error: uploadError } = await supabase.storage
    .from('erp-imports')
    .upload(storagePath, buffer, {
      contentType: fileExtension === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      upsert: true
    });
    
  if (uploadError) {
    console.error('Supabase Storage Upload Error:', uploadError);
    throw new Error(`Failed to upload raw import file to storage: ${uploadError.message}`);
  }
  
  // 6. Create Import Log entry (status = 'pending')
  const { error: logError } = await supabase
    .from('import_logs')
    .insert({
      id: importLogId,
      location_id: locationId,
      user_id: userId,
      file_name: filename,
      detected_type: detectedType,
      status: 'pending',
      row_count: rowsToImport.length,
      error_summary: null
    });
    
  if (logError) {
    console.error('Import Log Creation Error:', logError);
    // Cleanup storage file on error
    await supabase.storage.from('erp-imports').remove([storagePath]);
    throw new Error(`Failed to initialize import log: ${logError.message}`);
  }
  
  // 7. Map parsed rows to standard staging structure
  const stagingRows = rowsToImport.map(row => {
    const stagingRow: Record<string, any> = {
      location_id: locationId,
      import_log_id: importLogId,
      is_valid: true,
      validation_errors: null
    };
    
    for (const field of fields) {
      const rawValue = findValueByAliases(row, field);
      const normalizedValue = normalizeImportedValue(detectedType, row, field, rawValue);
      stagingRow[field] = normalizedValue !== '' ? normalizedValue : null;
    }
    
    return stagingRow;
  });
  
  // 8. Bulk insert staging records in chunks of 1000 to prevent request size issues
  const tableName = `staging_${detectedType}`;
  const BATCH_SIZE = 1000;
  
  try {
    for (let i = 0; i < stagingRows.length; i += BATCH_SIZE) {
      const chunk = stagingRows.slice(i, i + BATCH_SIZE);
      const { error: insertError } = await supabase
        .from(tableName)
        .insert(chunk);
        
      if (insertError) {
        console.error(`Bulk Insert Error on chunk starting at ${i}:`, insertError);
        throw new Error(`Staging ingestion failed: ${insertError.message}`);
      }
    }

    if (detectedType === 'invoices') {
      const stagingPaymentsRows: any[] = [];
      for (const row of rowsToImport) {
        const invNo = findValueByAliases(row, 'invoice_number');
        const paymentsAppliedRaw = findValueByAliases(row, 'payments_applied');
        const issuedAtRaw = findValueByAliases(row, 'issued_at');
        
        const paymentsApplied = parseFloat(paymentsAppliedRaw);
        if (invNo && !isNaN(paymentsApplied) && paymentsApplied > 0) {
          const paidAt = normalizeImportedValue('payments', row, 'paid_at', issuedAtRaw);
          stagingPaymentsRows.push({
            location_id: locationId,
            import_log_id: importLogId,
            invoice_number: invNo,
            amount_paid: paymentsAppliedRaw,
            payment_method: 'applied',
            paid_at: paidAt || null,
            is_valid: true,
            validation_errors: null
          });
        }
      }

      if (stagingPaymentsRows.length > 0) {
        for (let i = 0; i < stagingPaymentsRows.length; i += BATCH_SIZE) {
          const chunk = stagingPaymentsRows.slice(i, i + BATCH_SIZE);
          const { error: insertError } = await supabase
            .from('staging_payments')
            .insert(chunk);
            
          if (insertError) {
            console.error(`Bulk Insert Error on staging_payments chunk starting at ${i}:`, insertError);
            throw new Error(`Staging payments ingestion failed: ${insertError.message}`);
          }
        }
      }
    }
  } catch (err: any) {
    // Cleanup import log and storage on error
    await supabase.from('import_logs').delete().eq('id', importLogId);
    await supabase.storage.from('erp-imports').remove([storagePath]);
    throw err;
  }
  
  // Return metadata and first 10 rows as preview
  const previewRows = stagingRows.slice(0, 10);
  
  return {
    import_log_id: importLogId,
    detected_type: detectedType,
    columns,
    row_count: rowsToImport.length,
    preview_rows: previewRows
  };
}

function hasArchivedMarker(row: Record<string, string>) {
  return Boolean(findValueByAliases(row, 'archived')?.trim());
}
