import { AuthUser } from '../../types/auth';
import {
  OperationsBacklogFilterOption,
  OperationsPackageBacklog,
  OperationsPackageBacklogRow,
} from '../../types/clinics';
import { createAdminClient } from '../supabase/server';
import { normalizePersonName } from './location-labels';
import { listPackageUsageBacklogSourceRows, OperationsPackageUsageSourceRow } from './package-usage-source';
import { listCenterPractitionerRoster, listPractitionerPositionMap, toRosterOptions } from './practitioner-roster';

export type OperationsPackageBacklogQuery = {
  available_only?: boolean;
  location_id?: string | 'all';
  practitioner?: string;
  q?: string;
  service_category?: string;
};

export async function getOperationsPackageBacklog(
  user: AuthUser,
  query: OperationsPackageBacklogQuery
): Promise<OperationsPackageBacklog> {
  const supabase = createAdminClient() as any;
  const locationId = scopedLocationId(user, query.location_id);

  const [sourceRows, positionByName, roster] = await Promise.all([
    listPackageUsageBacklogSourceRows(supabase, {
      availableOnly: query.available_only !== false,
      locationId,
    }),
    listPractitionerPositionMap(supabase, locationId),
    listCenterPractitionerRoster(supabase, locationId),
  ]);

  const baseRows = sourceRows.map(row => ({
    appointment_date: row.appointment_date,
    business: row.business,
    expired: Boolean(row.expired),
    invoice_id_raw: row.invoice_id_raw,
    invoice_number: row.invoice_number,
    location_id: row.location_id,
    location_name: row.location_name || row.business,
    package_name: row.package_name,
    package_usage: row.package_usage,
    package_usage_id: row.package_usage_id,
    patient_code: row.patient_code,
    patient_full_name: row.patient_full_name,
    practitioner: row.practitioner,
    practitioner_position: positionByName.get(normalizePersonName(row.practitioner)) || null,
    purchased_at: row.purchased_at,
    service_category: row.service_category || serviceCategoryForRow(row),
    sessions_available: row.sessions_available,
    sessions_total: row.sessions_total,
    sessions_used: row.sessions_used,
    renewal_follow_up: row.sessions_available > 0 && row.sessions_available <= 2,
  }));

  const filteredRows = filterRows(baseRows, query);

  return {
    filter_options: {
      locations: toOptions(baseRows.map(row => ({ value: row.location_id, label: row.location_name }))),
      practitioners: toOptions([
        ...toRosterOptions(roster),
        ...baseRows.map(row => ({
            value: row.practitioner || '',
            label: row.practitioner_position
              ? `${row.practitioner || 'Unassigned'} · ${row.practitioner_position}`
              : row.practitioner || 'Unassigned',
          })),
      ]),
      service_categories: toOptions(baseRows.map(row => ({ value: row.service_category, label: row.service_category }))),
    },
    rows: filteredRows,
    summary: summarize(filteredRows),
  };
}

function scopedLocationId(user: AuthUser, locationId?: string | 'all') {
  if (user.role === 'super_admin') {
    return locationId || 'all';
  }
  return user.location_id;
}

function filterRows(rows: OperationsPackageBacklogRow[], query: OperationsPackageBacklogQuery) {
  const search = (query.q || '').trim().toLowerCase();

  return rows.filter(row => {
    if (query.service_category && row.service_category !== query.service_category) return false;
    if (query.practitioner && (row.practitioner || '') !== query.practitioner) return false;

    if (search) {
      const haystack = [
        row.patient_full_name,
        row.patient_code,
        row.invoice_id_raw,
        row.invoice_number,
        row.package_name,
        row.package_usage,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    return true;
  });
}

function summarize(rows: OperationsPackageBacklogRow[]) {
  return {
    clients: new Set(rows.map(row => row.patient_code)).size,
    package_invoices: rows.length,
    sessions_available: round(rows.reduce((sum, row) => sum + row.sessions_available, 0)),
    sessions_used: round(rows.reduce((sum, row) => sum + row.sessions_used, 0)),
  };
}

function toOptions(options: OperationsBacklogFilterOption[]) {
  const seen = new Set<string>();
  return options
    .filter(option => option.value)
    .filter(option => {
      const key = option.value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

function serviceCategoryForRow(row: Pick<OperationsPackageUsageSourceRow, 'package_name' | 'package_usage'>) {
  const parsed = parsePackageUsage(row.package_usage || '');
  return parsed || row.package_name || 'Unassigned';
}

function parsePackageUsage(value: string) {
  return value
    .replace(/^\([^)]*\)\s*/, '')
    .replace(/\(\s*[0-9]+(\.[0-9]+)?\s+usage\s*\)\s*$/i, '')
    .trim();
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}
