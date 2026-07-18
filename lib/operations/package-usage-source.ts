import { readFile } from 'fs/promises';
import path from 'path';
import { PREVIEW_LOCATION_ID } from '../api/local-preview';
import { normalizeOperationsLocationName } from './location-labels';
import { isMissingSchemaError } from './practitioner-roster';

const DRAFT_PACKAGE_USAGE_CSV = path.join(
  process.cwd(),
  'src',
  'data',
  'operations',
  'package-usages-prime-motion-ipoh-draft-2026-06-17.csv'
);

export type OperationsPackageUsageSourceRow = {
  appointment_date: string | null;
  archived: boolean;
  business: string;
  expired: boolean;
  invoice_id_raw: string | null;
  invoice_number: string | null;
  location_id: string;
  location_name: string | null;
  package_name: string;
  package_usage: string | null;
  package_usage_id: string;
  patient_code: string;
  patient_full_name: string;
  practitioner: string | null;
  purchased_at: string | null;
  service_category: string | null;
  sessions_available: number;
  sessions_total: number;
  sessions_used: number;
};

export async function listPackageUsageBacklogSourceRows(
  supabase: any,
  options: {
    availableOnly?: boolean;
    locationId?: string | 'all' | null;
  } = {}
): Promise<OperationsPackageUsageSourceRow[]> {
  try {
    return await listPackageUsageBacklogFromView(supabase, options);
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
  }

  try {
    return await listPackageUsageBacklogFromTable(supabase, options);
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
  }

  return listPackageUsageBacklogFromDraftCsv(options.locationId, options.availableOnly !== false);
}

async function listPackageUsageBacklogFromView(
  supabase: any,
  options: { availableOnly?: boolean; locationId?: string | 'all' | null }
) {
  let request = supabase
    .from('mv_operations_package_backlog')
    .select([
      'appointment_date',
      'archived',
      'business',
      'expired',
      'invoice_id_raw',
      'invoice_number',
      'location_id',
      'location_name',
      'package_name',
      'package_usage',
      'package_usage_id',
      'patient_code',
      'patient_full_name',
      'practitioner',
      'purchased_at',
      'service_category',
      'sessions_available',
      'sessions_total',
      'sessions_used',
    ].join(','))
    .eq('archived', false)
    .order('sessions_available', { ascending: false })
    .order('patient_full_name', { ascending: true })
    .limit(5000);

  if (options.locationId && options.locationId !== 'all') {
    request = request.eq('location_id', options.locationId);
  }

  if (options.availableOnly !== false) {
    request = request.gt('sessions_available', 0);
  }

  const { data, error } = await request;
  if (error) throw error;
  return ((data || []) as any[]).map(row => normalizeSourceRow(row));
}

async function listPackageUsageBacklogFromTable(
  supabase: any,
  options: { availableOnly?: boolean; locationId?: string | 'all' | null }
) {
  let request = supabase
    .from('package_usages')
    .select([
      'appointment_date',
      'archived',
      'business',
      'expired',
      'invoice_id_raw',
      'invoice_number',
      'location_id',
      'package_name',
      'package_usage',
      'package_usage_id',
      'patient_code',
      'patient_full_name',
      'practitioner',
      'purchased_at',
      'quantity',
      'remaining',
      'used',
    ].join(','))
    .eq('archived', false)
    .order('remaining', { ascending: false })
    .order('patient_full_name', { ascending: true })
    .limit(5000);

  if (options.locationId && options.locationId !== 'all') {
    request = request.eq('location_id', options.locationId);
  }

  if (options.availableOnly !== false) {
    request = request.gt('remaining', 0);
  }

  const { data, error } = await request;
  if (error) throw error;

  return ((data || []) as any[]).map(row => normalizeSourceRow({
    ...row,
    location_name: normalizeOperationsLocationName(row.location_id, row.business),
    sessions_available: row.remaining,
    sessions_total: row.quantity,
    sessions_used: row.used,
  }));
}

async function listPackageUsageBacklogFromDraftCsv(locationId?: string | 'all' | null, availableOnly = true) {
  const content = await readFile(DRAFT_PACKAGE_USAGE_CSV, 'utf8');
  const [headerLine, ...lines] = content.split(/\r?\n/).filter(Boolean);
  const headers = parseCsvLine(headerLine);
  const effectiveLocationId = locationId && locationId !== 'all' ? locationId : PREVIEW_LOCATION_ID;

  return lines
    .map(line => rowFromCsv(headers, parseCsvLine(line), effectiveLocationId))
    .filter(row => !row.archived)
    .filter(row => !availableOnly || row.sessions_available > 0);
}

function rowFromCsv(headers: string[], values: string[], locationId: string): OperationsPackageUsageSourceRow {
  const row = Object.fromEntries(headers.map((header, index) => [header, values[index] || '']));
  const business = row.Business || 'Healing Care Plt';
  const packageUsage = row.Items || null;

  return {
    appointment_date: parseDraftDate(row['Appointment Date']),
    archived: false,
    business,
    expired: /^yes$/i.test(row.Expired || ''),
    invoice_id_raw: row['Invoice ID'] || null,
    invoice_number: row['Invoice No'] || null,
    location_id: locationId,
    location_name: normalizeOperationsLocationName(locationId, business),
    package_name: row['Package Name'] || 'Unassigned package',
    package_usage: packageUsage,
    package_usage_id: row['Package Used ID'] || `${row['Patient ID']}-${row['Invoice ID']}`,
    patient_code: row['Patient ID'] || 'Unassigned',
    patient_full_name: row['Patient Full Name'] || 'Unassigned patient',
    practitioner: row.Practitioner || null,
    purchased_at: parseDraftDate(row['Purchased At']),
    service_category: parsePackageUsage(packageUsage || ''),
    sessions_available: numeric(row.Remaining),
    sessions_total: numeric(row.Quantity),
    sessions_used: numeric(row.Used),
  };
}

function normalizeSourceRow(row: any): OperationsPackageUsageSourceRow {
  return {
    appointment_date: row.appointment_date || null,
    archived: Boolean(row.archived),
    business: row.business || '',
    expired: Boolean(row.expired),
    invoice_id_raw: row.invoice_id_raw || null,
    invoice_number: row.invoice_number || null,
    location_id: row.location_id,
    location_name: normalizeOperationsLocationName(row.location_id, row.location_name || row.business),
    package_name: row.package_name || 'Unassigned package',
    package_usage: row.package_usage || null,
    package_usage_id: row.package_usage_id,
    patient_code: row.patient_code || 'Unassigned',
    patient_full_name: row.patient_full_name || 'Unassigned patient',
    practitioner: row.practitioner || null,
    purchased_at: row.purchased_at || null,
    service_category: row.service_category || parsePackageUsage(row.package_usage || '') || row.package_name || 'Unassigned',
    sessions_available: numeric(row.sessions_available),
    sessions_total: numeric(row.sessions_total),
    sessions_used: numeric(row.sessions_used),
  };
}

function parseCsvLine(line: string) {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  result.push(current);
  return result;
}

function parseDraftDate(value: string | null | undefined) {
  const text = (value || '').trim();
  if (!text || text === 'N/A') return null;
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/);
  if (!match) return text;
  const [, day, month, year, hour = '00', minute = '00', second = '00'] = match;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}+08:00`;
}

function parsePackageUsage(value: string) {
  return value
    .replace(/^\([^)]*\)\s*/, '')
    .replace(/\(\s*[0-9]+(\.[0-9]+)?\s+usage\s*\)\s*$/i, '')
    .trim();
}

function numeric(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
