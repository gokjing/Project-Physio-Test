import { createAdminClient } from '../supabase/server';
import { ImportType } from './detector';
import {
  StagingPatientSchema,
  StagingTherapistSchema,
  StagingServiceSchema,
  StagingAppointmentSchema,
  StagingInvoiceSchema,
  StagingInvoiceItemSchema,
  StagingPaymentSchema,
  StagingPackageUsageSchema
} from '../validations/import';

export interface ValidationSummary {
  valid_count: number;
  invalid_count: number;
  status: 'validated' | 'failed' | 'committed';
}

/**
 * Validates all staging rows for a specific import log session.
 */
export async function validateImportSession(importLogId: string): Promise<ValidationSummary> {
  const supabase = createAdminClient() as any;
  
  // 1. Fetch import log session
  const { data: importLog, error: logError } = await supabase
    .from('import_logs')
    .select('*')
    .eq('id', importLogId)
    .single();
    
  if (logError || !importLog) {
    throw new Error(`Import session not found: ${logError?.message || ''}`);
  }
  
  const { location_id: locationId, detected_type: detectedType } = importLog;
  const tableName = `staging_${detectedType}`;

  if (importLog.status === 'committed') {
    return {
      valid_count: importLog.row_count || 0,
      invalid_count: 0,
      status: 'committed',
    };
  }
  
  // 2. Fetch all staging records for this import
  const { data: stagingRows, error: fetchStagingError } = await supabase
    .from(tableName)
    .select('*')
    .eq('import_log_id', importLogId);
    
  if (fetchStagingError || !stagingRows) {
    throw new Error(`Failed to retrieve staging records: ${fetchStagingError?.message || ''}`);
  }

  if (stagingRows.length === 0) {
    throw new Error('No staging rows are available for this import. It may already have been committed or cleaned up.');
  }
  
  // 3. Preload reference registries (avoiding N+1 database queries)
  const patientCodes = new Set<string>();
  const therapistCodes = new Set<string>();
  const serviceCodes = new Set<string>();
  const invoiceNumbers = new Set<string>();
  const partnerNames = new Set<string>();
  
  if (detectedType === 'appointments' || detectedType === 'invoices' || detectedType === 'invoice_items') {
    const { data: patients } = await supabase
      .from('patients')
      .select('patient_code')
      .eq('location_id', locationId);
    ((patients || []) as any[]).forEach(p => patientCodes.add(p.patient_code.toLowerCase().trim()));
  }
  
  if (detectedType === 'appointments') {
    // Preload employees and practitioner mappings. Staging files may still call these therapist codes.
    const { data: therapists } = await supabase
      .from('employees')
      .select('employee_code')
      .eq('location_id', locationId);
    ((therapists || []) as any[]).forEach(t => therapistCodes.add(t.employee_code.toLowerCase().trim()));
    
    const { data: therapistMaps } = await supabase
      .from('employee_mapping')
      .select('erp_employee_code')
      .eq('location_id', locationId);
    ((therapistMaps || []) as any[]).forEach(m => therapistCodes.add(m.erp_employee_code.toLowerCase().trim()));
    
    // Preload active services and service mappings
    const { data: services } = await supabase
      .from('services')
      .select('service_code')
      .eq('location_id', locationId);
    ((services || []) as any[]).forEach(s => serviceCodes.add(s.service_code.toLowerCase().trim()));
    
    const { data: serviceMaps } = await supabase
      .from('service_mapping')
      .select('erp_service_code')
      .eq('location_id', locationId);
    ((serviceMaps || []) as any[]).forEach(m => serviceCodes.add(m.erp_service_code.toLowerCase().trim()));
  }
  
  if (detectedType === 'payments') {
    // Preload active invoice numbers
    const { data: invoices } = await supabase
      .from('invoices')
      .select('invoice_number')
      .eq('location_id', locationId);
    ((invoices || []) as any[]).forEach(inv => invoiceNumbers.add(inv.invoice_number.toLowerCase().trim()));
  }
  
  if (detectedType === 'patients') {
    // Preload active partners and partner mappings
    const { data: partners } = await supabase
      .from('partners')
      .select('company_name')
      .eq('location_id', locationId);
    ((partners || []) as any[]).forEach(p => partnerNames.add(p.company_name.toLowerCase().trim()));
    
    const { data: partnerMaps } = await supabase
      .from('partner_mapping')
      .select('erp_partner_name')
      .eq('location_id', locationId);
    ((partnerMaps || []) as any[]).forEach(m => partnerNames.add(m.erp_partner_name.toLowerCase().trim()));
  }
  
  // 4. Resolve the Zod Schema
  let schema: any;
  switch (detectedType) {
    case 'patients': schema = StagingPatientSchema; break;
    case 'therapists': schema = StagingTherapistSchema; break;
    case 'services': schema = StagingServiceSchema; break;
    case 'appointments': schema = StagingAppointmentSchema; break;
    case 'invoice_items': schema = StagingInvoiceItemSchema; break;
    case 'invoices': schema = StagingInvoiceSchema; break;
    case 'payments': schema = StagingPaymentSchema; break;
    case 'package_usages': schema = StagingPackageUsageSchema; break;
    default: throw new Error(`Unknown import type: ${detectedType}`);
  }
  
  // 5. Run validations on each staging row
  const validatedStagingRows = (stagingRows as any[]).map(row => {
    const cleanRow: Record<string, any> = {};
    // Extract only standard columns for Zod parsing
    for (const key of Object.keys(row)) {
      if (!['id', 'location_id', 'import_log_id', 'is_valid', 'validation_errors', 'created_at'].includes(key)) {
        cleanRow[key] = row[key] !== null ? String(row[key]) : '';
      }
    }
    
    const zodResult = schema.safeParse(cleanRow);
    const errors: Record<string, string[]> = {};
    
    // Add schema-level validation errors
    if (!zodResult.success) {
      const formatted = zodResult.error.format();
      for (const field of Object.keys(formatted)) {
        if (field !== '_errors') {
          errors[field] = (formatted as any)[field]._errors;
        }
      }
    }
    
    // Add cross-reference registry checks
    const patCode = (row.patient_code || '').toLowerCase().trim();
    const thCode = (row.therapist_code || '').toLowerCase().trim();
    const srvCode = (row.service_code || '').toLowerCase().trim();
    const invNum = (row.invoice_number || '').toLowerCase().trim();
    const partName = (row.source_partner_name || '').toLowerCase().trim();
    
    if ((detectedType === 'appointments' || detectedType === 'invoices' || detectedType === 'invoice_items') && patCode) {
      if (!patientCodes.has(patCode)) {
        errors.patient_code = [...(errors.patient_code || []), `Patient code "${row.patient_code}" does not exist in patients registry.`];
      }
    }
    
    if (detectedType === 'appointments') {
      if (thCode && !therapistCodes.has(thCode)) {
        errors.therapist_code = [...(errors.therapist_code || []), `Therapist code "${row.therapist_code}" is unmapped. Please resolve in Mappings.`];
      }
      if (srvCode && !serviceCodes.has(srvCode)) {
        errors.service_code = [...(errors.service_code || []), `Service code "${row.service_code}" is unmapped. Please resolve in Mappings.`];
      }
    }
    
    if (detectedType === 'payments' && invNum) {
      if (!invoiceNumbers.has(invNum)) {
        errors.invoice_number = [...(errors.invoice_number || []), `Invoice number "${row.invoice_number}" does not exist in invoices registry.`];
      }
    }
    
    if (detectedType === 'patients' && partName) {
      if (!partnerNames.has(partName)) {
        errors.source_partner_name = [...(errors.source_partner_name || []), `Partner name "${row.source_partner_name}" is unmapped. Please resolve in Mappings.`];
      }
    }
    
    const isValid = Object.keys(errors).length === 0;
    return {
      ...row,
      is_valid: isValid,
      validation_errors: isValid ? null : errors
    };
  });
  
  // 6. Write validation results back to staging tables using bulk upsert
  const BATCH_SIZE = 500;
  for (let i = 0; i < validatedStagingRows.length; i += BATCH_SIZE) {
    const chunk = validatedStagingRows.slice(i, i + BATCH_SIZE);
    const { error: updateError } = await supabase
      .from(tableName)
      .upsert(chunk);
      
    if (updateError) {
      console.error(`Failed to upsert validation results at batch starting with ${i}:`, updateError);
      throw new Error(`Failed to write validation results: ${updateError.message}`);
    }
  }
  
  // 7. Update Import Log status and error summary
  const validCount = validatedStagingRows.filter(r => r.is_valid).length;
  const invalidCount = validatedStagingRows.length - validCount;
  const status = invalidCount > 0 ? 'failed' : 'validated';
  
  // Get sample errors to populate summary
  const sampleErrors = validatedStagingRows
    .filter((r: any) => !r.is_valid)
    .slice(0, 50)
    .map((r: any) => ({
      staging_id: r.id,
      errors: r.validation_errors
    }));
    
  const { error: logUpdateError } = await supabase
    .from('import_logs')
    .update({
      status,
      error_summary: {
        valid_count: validCount,
        invalid_count: invalidCount,
        errors: sampleErrors
      }
    })
    .eq('id', importLogId);
    
  if (logUpdateError) {
    console.error('Failed to update import log status:', logUpdateError);
    throw new Error(`Failed to finalize validation status: ${logUpdateError.message}`);
  }
  
  return {
    valid_count: validCount,
    invalid_count: invalidCount,
    status
  };
}
