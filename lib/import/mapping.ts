import { createAdminClient } from '../supabase/server';
import { validateImportSession } from './validate';
import { CreateMappingInput } from '../validations/mapping';
import { ForbiddenError, NotFoundError } from '../api/errors';

export interface UnresolvedMappingsResult {
  import_log_id: string;
  detected_type: string;
  unresolved: {
    therapists?: string[];
    services?: string[];
    partners?: string[];
    patients?: string[];
    invoices?: string[];
  };
}

export type MappingType = 'therapist' | 'service' | 'partner' | 'contact';

export type MappingOption = {
  detail: string | null;
  id: string;
  label: string;
};

/**
 * Retrieves existing mappings for a specific type and location.
 */
export async function getMappings(locationId: string, type: MappingType) {
  const supabase = createAdminClient() as any;
  const tableName = type === 'therapist' ? 'employee_mapping' : `${type}_mapping`;
  
  // Construct fields depending on mapping table structure
  let selectFields = '*';
  if (type === 'therapist') {
    selectFields = '*, employees(full_name)';
  } else if (type === 'service') {
    selectFields = '*, services(name)';
  } else if (type === 'partner') {
    selectFields = '*, partners(company_name)';
  } else if (type === 'contact') {
    selectFields = '*, contacts(first_name, last_name)';
  }
  
  const { data, error } = await supabase
    .from(tableName)
    .select(selectFields)
    .eq('location_id', locationId);
    
  if (error) {
    throw new Error(`Failed to retrieve mappings: ${error.message}`);
  }
  
  return data;
}

export async function getMappingOptions(locationId: string, type: MappingType): Promise<MappingOption[]> {
  const supabase = createAdminClient() as any;

  if (type === 'therapist') {
    const { data, error } = await supabase
      .from('employees')
      .select('id,employee_code,full_name,position,status')
      .eq('location_id', locationId)
      .eq('status', 'active')
      .order('full_name', { ascending: true })
      .limit(200);
    if (error) throw error;

    return ((data || []) as any[]).map(row => ({
      id: row.id,
      label: row.full_name,
      detail: [row.employee_code, row.position].filter(Boolean).join(' / ') || null,
    }));
  }

  if (type === 'service') {
    const { data, error } = await supabase
      .from('services')
      .select('id,service_code,name,category')
      .eq('location_id', locationId)
      .order('name', { ascending: true })
      .limit(200);
    if (error) throw error;

    return ((data || []) as any[]).map(row => ({
      id: row.id,
      label: row.name,
      detail: [row.service_code, row.category].filter(Boolean).join(' / ') || null,
    }));
  }

  if (type === 'partner') {
    const { data, error } = await supabase
      .from('partners')
      .select('id,company_name,industry,status')
      .eq('location_id', locationId)
      .neq('status', 'archived')
      .order('company_name', { ascending: true })
      .limit(200);
    if (error) throw error;

    return ((data || []) as any[]).map(row => ({
      id: row.id,
      label: row.company_name,
      detail: row.industry || null,
    }));
  }

  const { data, error } = await supabase
    .from('contacts')
    .select('id,first_name,last_name,email,status')
    .eq('location_id', locationId)
    .neq('status', 'archived')
    .order('first_name', { ascending: true })
    .limit(200);
  if (error) throw error;

  return ((data || []) as any[]).map(row => ({
    id: row.id,
    label: `${row.first_name} ${row.last_name}`.trim(),
    detail: row.email || null,
  }));
}

/**
 * Creates or updates a mapping translation in the database.
 */
export async function createMapping(locationId: string, data: CreateMappingInput) {
  const supabase = createAdminClient() as any;
  const tableName = data.type === 'therapist' ? 'employee_mapping' : `${data.type}_mapping`;
  
  let insertPayload: Record<string, any> = {
    location_id: locationId
  };
  
  if (data.type === 'therapist') {
    insertPayload.erp_employee_code = data.erp_code;
    insertPayload.employee_id = data.internal_id;
  } else if (data.type === 'service') {
    insertPayload.erp_service_code = data.erp_code;
    insertPayload.service_id = data.internal_id;
  } else if (data.type === 'partner') {
    insertPayload.erp_partner_name = data.erp_code;
    insertPayload.partner_id = data.internal_id;
  } else if (data.type === 'contact') {
    insertPayload.erp_contact_ref = data.erp_code;
    insertPayload.contact_id = data.internal_id;
  }
  
  // Upsert the mapping (all tables have unique location_id + erp_code constraints)
  const { data: record, error } = await supabase
    .from(tableName)
    .upsert(insertPayload)
    .select('*')
    .single();
    
  if (error) {
    throw new Error(`Failed to create mapping: ${error.message}`);
  }
  
  return record;
}

/**
 * Scan a pending import log staging table and identify unresolved references.
 */
export async function getUnresolvedMappings(locationId: string, importLogId: string): Promise<UnresolvedMappingsResult> {
  const supabase = createAdminClient() as any;
  
  // 1. Retrieve the import log session
  const { data: importLog, error: logError } = await supabase
    .from('import_logs')
    .select('*')
    .eq('id', importLogId)
    .single();
    
  if (logError || !importLog) {
    throw new Error(`Import session not found: ${logError?.message || ''}`);
  }

  if (importLog.location_id !== locationId) {
    throw new ForbiddenError('You do not have access to this import session.');
  }
  
  const detectedType = importLog.detected_type;
  const tableName = `staging_${detectedType}`;
  
  // 2. Fetch all staging records
  const { data: rows, error: fetchStagingError } = await supabase
    .from(tableName)
    .select('*')
    .eq('import_log_id', importLogId);
    
  if (fetchStagingError || !rows) {
    throw new Error(`Failed to retrieve staging records: ${fetchStagingError?.message || ''}`);
  }
  
  const unresolved: UnresolvedMappingsResult['unresolved'] = {};
  
  // 3. Scan unique references based on type
  const stagingRows = rows as any[];

  if (detectedType === 'appointments') {
    // Check therapists
    const uniqueTherapistCodes = Array.from(new Set(stagingRows.map((r: any) => r.therapist_code).filter(Boolean))) as string[];
    if (uniqueTherapistCodes.length > 0) {
      // Find which ones exist in database or mappings
      const { data: activeTherapists } = await supabase
        .from('employees')
        .select('employee_code')
        .eq('location_id', locationId)
        .in('employee_code', uniqueTherapistCodes);
      const activeCodes = new Set(((activeTherapists || []) as any[]).map(t => t.employee_code.toLowerCase().trim()));
      
      const { data: mappedTherapists } = await supabase
        .from('employee_mapping')
        .select('erp_employee_code')
        .eq('location_id', locationId)
        .in('erp_employee_code', uniqueTherapistCodes);
      const mappedCodes = new Set(((mappedTherapists || []) as any[]).map(m => m.erp_employee_code.toLowerCase().trim()));
      
      const missing = uniqueTherapistCodes.filter(c => !activeCodes.has(c.toLowerCase().trim()) && !mappedCodes.has(c.toLowerCase().trim()));
      if (missing.length > 0) unresolved.therapists = missing;
    }
    
    // Check services
    const uniqueServiceCodes = Array.from(new Set(stagingRows.map((r: any) => r.service_code).filter(Boolean))) as string[];
    if (uniqueServiceCodes.length > 0) {
      const { data: activeServices } = await supabase
        .from('services')
        .select('service_code')
        .eq('location_id', locationId)
        .in('service_code', uniqueServiceCodes);
      const activeCodes = new Set(((activeServices || []) as any[]).map(s => s.service_code.toLowerCase().trim()));
      
      const { data: mappedServices } = await supabase
        .from('service_mapping')
        .select('erp_service_code')
        .eq('location_id', locationId)
        .in('erp_service_code', uniqueServiceCodes);
      const mappedCodes = new Set(((mappedServices || []) as any[]).map(m => m.erp_service_code.toLowerCase().trim()));
      
      const missing = uniqueServiceCodes.filter(c => !activeCodes.has(c.toLowerCase().trim()) && !mappedCodes.has(c.toLowerCase().trim()));
      if (missing.length > 0) unresolved.services = missing;
    }
    
    // Check patient_code references
    const uniquePatientCodes = Array.from(new Set(stagingRows.map((r: any) => r.patient_code).filter(Boolean))) as string[];
    if (uniquePatientCodes.length > 0) {
      const { data: activePatients } = await supabase
        .from('patients')
        .select('patient_code')
        .eq('location_id', locationId)
        .in('patient_code', uniquePatientCodes);
      const activeCodes = new Set(((activePatients || []) as any[]).map(p => p.patient_code.toLowerCase().trim()));
      
      const missing = uniquePatientCodes.filter(c => !activeCodes.has(c.toLowerCase().trim()));
      if (missing.length > 0) unresolved.patients = missing;
    }
  }
  
  if (detectedType === 'invoices' || detectedType === 'invoice_items') {
    // Check patient_code references
    const uniquePatientCodes = Array.from(new Set(stagingRows.map((r: any) => r.patient_code).filter(Boolean))) as string[];
    if (uniquePatientCodes.length > 0) {
      const { data: activePatients } = await supabase
        .from('patients')
        .select('patient_code')
        .eq('location_id', locationId)
        .in('patient_code', uniquePatientCodes);
      const activeCodes = new Set(((activePatients || []) as any[]).map(p => p.patient_code.toLowerCase().trim()));
      
      const missing = uniquePatientCodes.filter(c => !activeCodes.has(c.toLowerCase().trim()));
      if (missing.length > 0) unresolved.patients = missing;
    }
  }
  
  if (detectedType === 'payments') {
    // Check invoice_number references
    const uniqueInvoiceNumbers = Array.from(new Set(stagingRows.map((r: any) => r.invoice_number).filter(Boolean))) as string[];
    if (uniqueInvoiceNumbers.length > 0) {
      const { data: activeInvoices } = await supabase
        .from('invoices')
        .select('invoice_number')
        .eq('location_id', locationId)
        .in('invoice_number', uniqueInvoiceNumbers);
      const activeNums = new Set(((activeInvoices || []) as any[]).map(i => i.invoice_number.toLowerCase().trim()));
      
      const missing = uniqueInvoiceNumbers.filter(c => !activeNums.has(c.toLowerCase().trim()));
      if (missing.length > 0) unresolved.invoices = missing;
    }
  }
  
  if (detectedType === 'patients') {
    // Check partner names
    const uniquePartnerNames = Array.from(new Set(stagingRows.map((r: any) => r.source_partner_name).filter(Boolean))) as string[];
    if (uniquePartnerNames.length > 0) {
      const { data: activePartners } = await supabase
        .from('partners')
        .select('company_name')
        .eq('location_id', locationId)
        .in('company_name', uniquePartnerNames);
      const activeNames = new Set(((activePartners || []) as any[]).map(p => p.company_name.toLowerCase().trim()));
      
      const { data: mappedPartners } = await supabase
        .from('partner_mapping')
        .select('erp_partner_name')
        .eq('location_id', locationId)
        .in('erp_partner_name', uniquePartnerNames);
      const mappedNames = new Set(((mappedPartners || []) as any[]).map(m => m.erp_partner_name.toLowerCase().trim()));
      
      const missing = uniquePartnerNames.filter(n => !activeNames.has(n.toLowerCase().trim()) && !mappedNames.has(n.toLowerCase().trim()));
      if (missing.length > 0) unresolved.partners = missing;
    }
  }
  
  return {
    import_log_id: importLogId,
    detected_type: detectedType,
    unresolved
  };
}

/**
 * Re-validates the staging records of an import session (usually called after mappings are created).
 */
export async function applyMappings(locationId: string, importLogId: string) {
  await assertImportSessionLocation(locationId, importLogId);
  return validateImportSession(importLogId);
}

async function assertImportSessionLocation(locationId: string, importLogId: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('import_logs')
    .select('location_id')
    .eq('id', importLogId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new NotFoundError('Import log session not found.');
  if (data.location_id !== locationId) {
    throw new ForbiddenError('You do not have access to this import session.');
  }
}
