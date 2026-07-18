export type ImportType = 'patients' | 'appointments' | 'invoice_items' | 'invoices' | 'payments' | 'services' | 'therapists' | 'package_usages';

/**
 * Detects the type of import from the uploaded file's name.
 * Filename matches:
 * - 'patients' -> staging_patients
 * - 'appointments' -> staging_appointments
 * - 'invoice items' -> staging_invoice_items
 * - 'invoices' -> staging_invoices
 * - 'payments' -> staging_payments
 * - 'services' -> staging_services
 * - 'therapists' -> staging_therapists
 * - 'package usages' -> staging_package_usages
 */
export function detectImportType(filename: string): ImportType {
  const lower = filename.toLowerCase();
  
  if (lower.includes('patient')) {
    return 'patients';
  }
  if (lower.includes('appointment')) {
    return 'appointments';
  }
  if (lower.includes('invoice item') || lower.includes('invoice_item') || lower.includes('invoice-item')) {
    return 'invoice_items';
  }
  if (lower.includes('package usage') || lower.includes('package usages') || lower.includes('package_usage') || lower.includes('package-usages')) {
    return 'package_usages';
  }
  if (lower.includes('invoice')) {
    return 'invoices';
  }
  if (lower.includes('payment')) {
    return 'payments';
  }
  if (lower.includes('service')) {
    return 'services';
  }
  if (lower.includes('therapist')) {
    return 'therapists';
  }
  
  throw new Error(`Could not detect import type from filename: "${filename}". Filename must contain one of: patients, appointments, invoice items, invoices, payments, services, therapists, package usages.`);
}
