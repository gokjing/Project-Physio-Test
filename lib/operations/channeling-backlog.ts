import { AuthUser } from '../../types/auth';
import {
  OperationsBacklogFilterOption,
  OperationsChannelingBacklog,
  OperationsChannelingPractitionerBacklog,
  OperationsChannelingUnmatchedBacklog,
} from '../../types/clinics';
import { createAdminClient } from '../supabase/server';
import { normalizeOperationsLocationName, normalizePersonName } from './location-labels';
import { listPackageUsageBacklogSourceRows } from './package-usage-source';
import { isMissingSchemaError, listCenterPractitionerRoster, positionLabel } from './practitioner-roster';

export type OperationsChannelingBacklogQuery = {
  location_id?: string;
};

type LocationRow = {
  id: string;
  name: string;
  status?: string | null;
};

type PackageBacklogRow = {
  appointment_date: string | null;
  package_usage_id: string;
  patient_code: string;
  practitioner: string | null;
  sessions_available: unknown;
};

type LatestImportRow = {
  created_at: string | null;
  file_name: string | null;
  id: string;
  row_count: number | null;
};

type Aggregate = {
  activeClients: Set<string>;
  latestAppointmentDate: string | null;
  packageInvoices: number;
  therapistEarnedBacklog: number;
};

export async function getOperationsChannelingBacklog(
  user: AuthUser,
  query: OperationsChannelingBacklogQuery
): Promise<OperationsChannelingBacklog> {
  const supabase = createAdminClient() as any;
  const locationId = scopedLocationId(user, query.location_id);

  const [location, locations, roster, backlogRows, latestImport] = await Promise.all([
    getLocation(supabase, locationId),
    listLocationOptions(supabase, user),
    listActivePractitioners(supabase, locationId),
    listPackageBacklogRows(supabase, locationId),
    getLatestPackageUsageImport(supabase, locationId),
  ]);

  const aggregateByPractitioner = aggregateBacklog(backlogRows);
  const rosterKeys = new Set(roster.map(practitioner => normalizePersonName(practitioner.name)));

  const practitioners: OperationsChannelingPractitionerBacklog[] = roster.map((practitioner, index) => {
    const aggregate = aggregateByPractitioner.get(normalizePersonName(practitioner.name)) || emptyAggregate();
    const therapistEarnedBacklog = round(aggregate.therapistEarnedBacklog);

    return {
      active_clients: aggregate.activeClients.size,
      available_slots: 0,
      center_assigned_backlog: 0,
      is_assignment_candidate: true,
      latest_appointment_date: aggregate.latestAppointmentDate,
      package_invoices: aggregate.packageInvoices,
      practitioner_id: practitioner.id || `practitioner-${index}`,
      practitioner_name: practitioner.name,
      practitioner_position: positionLabel(practitioner.position),
      therapist_earned_backlog: therapistEarnedBacklog,
      total_backlog: therapistEarnedBacklog,
    };
  });

  const unmatchedPractitioners: OperationsChannelingUnmatchedBacklog[] = [...aggregateByPractitioner.entries()]
    .filter(([name]) => name && !rosterKeys.has(name))
    .map(([name, aggregate]) => ({
      active_clients: aggregate.activeClients.size,
      latest_appointment_date: aggregate.latestAppointmentDate,
      package_invoices: aggregate.packageInvoices,
      practitioner: displayNameForAggregate(name, backlogRows),
      therapist_earned_backlog: round(aggregate.therapistEarnedBacklog),
    }))
    .sort((a, b) => b.therapist_earned_backlog - a.therapist_earned_backlog || a.practitioner.localeCompare(b.practitioner));

  return {
    filter_options: {
      locations,
    },
    latest_import: latestImport
      ? {
          created_at: latestImport.created_at,
          file_name: latestImport.file_name,
          id: latestImport.id,
          row_count: Number(latestImport.row_count || 0),
        }
      : null,
    location: {
      id: location.id,
      name: normalizeOperationsLocationName(location.id, location.name),
    },
    practitioners,
    unmatched_practitioners: unmatchedPractitioners,
    summary: {
      active_clients: new Set(backlogRows.map(row => row.patient_code).filter(Boolean)).size,
      assignment_candidates: practitioners.length,
      package_invoices: backlogRows.length,
      therapist_earned_backlog: round(backlogRows.reduce((sum, row) => sum + numeric(row.sessions_available), 0)),
      unmatched_practitioners: unmatchedPractitioners.length,
    },
  };
}

function scopedLocationId(user: AuthUser, locationId?: string) {
  if (user.role === 'super_admin') {
    const scoped = locationId || user.location_id;
    if (!scoped) throw new Error('location_id is required for channeling backlog.');
    return scoped;
  }
  return user.location_id;
}

async function getLocation(supabase: any, locationId: string): Promise<LocationRow> {
  const { data, error } = await supabase
    .from('locations')
    .select('id,name,status')
    .eq('id', locationId)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    return { id: locationId, name: normalizeOperationsLocationName(locationId, null) };
  }
  return data as LocationRow;
}

async function listLocationOptions(supabase: any, user: AuthUser): Promise<OperationsBacklogFilterOption[]> {
  let request = supabase
    .from('locations')
    .select('id,name,status')
    .order('name', { ascending: true });

  if (user.role !== 'super_admin') {
    request = request.eq('id', user.location_id);
  }

  const { data, error } = await request;
  if (error) throw error;

  return ((data || []) as LocationRow[])
    .filter(location => location.status !== 'inactive')
    .map(location => ({
      label: normalizeOperationsLocationName(location.id, location.name),
      value: location.id,
    }));
}

async function listActivePractitioners(supabase: any, locationId: string) {
  return listCenterPractitionerRoster(supabase, locationId);
}

async function listPackageBacklogRows(supabase: any, locationId: string): Promise<PackageBacklogRow[]> {
  return listPackageUsageBacklogSourceRows(supabase, {
    availableOnly: true,
    locationId,
  });
}

async function getLatestPackageUsageImport(supabase: any, locationId: string): Promise<LatestImportRow | null> {
  const { data, error } = await supabase
    .from('import_logs')
    .select('id,file_name,row_count,created_at')
    .eq('location_id', locationId)
    .eq('detected_type', 'package_usages')
    .eq('status', 'committed')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as LatestImportRow | null;
}

function aggregateBacklog(rows: PackageBacklogRow[]) {
  const result = new Map<string, Aggregate>();

  for (const row of rows) {
    const key = normalizePersonName(row.practitioner);
    if (!key) continue;

    const aggregate = result.get(key) || emptyAggregate();
    aggregate.activeClients.add(row.patient_code);
    aggregate.packageInvoices += 1;
    aggregate.therapistEarnedBacklog += numeric(row.sessions_available);

    if (row.appointment_date && (!aggregate.latestAppointmentDate || row.appointment_date > aggregate.latestAppointmentDate)) {
      aggregate.latestAppointmentDate = row.appointment_date;
    }

    result.set(key, aggregate);
  }

  return result;
}

function emptyAggregate(): Aggregate {
  return {
    activeClients: new Set<string>(),
    latestAppointmentDate: null,
    packageInvoices: 0,
    therapistEarnedBacklog: 0,
  };
}

function displayNameForAggregate(normalizedName: string, rows: PackageBacklogRow[]) {
  const row = rows.find(item => normalizePersonName(item.practitioner) === normalizedName);
  return row?.practitioner || normalizedName;
}

function numeric(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}
