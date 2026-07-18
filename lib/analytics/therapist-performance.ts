import { createAdminClient } from '../supabase/server';
import { AnalyticsDateRange, TherapistMonthlyLocationPerformance, TherapistPerformanceDashboard, TherapistPerformanceRow } from '../../types/analytics';
import { numeric, round, percent, safeDivide } from './helpers';

const WORKING_DAYS_PER_MONTH = 22;
const MONTHLY_SESSION_CAPACITY = 255;

type TherapistViewRow = {
  employee_id: string | null;
  employee_name: string | null;
  location_id: string;
  patient_id: string;
  appointment_start: string;
  is_completed: boolean;
  sessions_delivered: unknown;
  delivered_hours: unknown;
};

export type ArrivedAppointmentRow = {
  id: string;
  employee_id: string | null;
  location_id: string;
  patient_id: string;
  scheduled_at: string;
  end_at: string | null;
};

type EmployeeProfileRow = {
  id: string;
  full_name: string | null;
  location_id?: string | null;
  position?: string | null;
  specialization?: string | null;
  status?: string | null;
  employee_status?: string | null;
  end_date?: string | null;
};

type LocationRow = {
  id: string;
  name: string;
};

export type TherapistProfile = {
  id: string;
  full_name: string;
  location_id: string;
  position: string | null;
  end_date: string | null;
};

function normalizeName(name: string | null): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function selectedMonthCount(range: AnalyticsDateRange) {
  const fromYear = Number(range.from.slice(0, 4));
  const fromMonth = Number(range.from.slice(5, 7));
  const toYear = Number(range.to.slice(0, 4));
  const toMonth = Number(range.to.slice(5, 7));

  return Math.max(1, ((toYear - fromYear) * 12) + (toMonth - fromMonth) + 1);
}

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  const message = error.message || '';
  const code = error.code || '';
  return (
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    code === '42703' ||
    code === '42P01' ||
    message.includes('schema cache') ||
    message.includes('does not exist')
  );
}

async function fetchPerformanceData(
  supabase: any,
  locationId: string,
  range: AnalyticsDateRange,
  therapistId?: string,
  therapistProfiles?: TherapistProfile[]
): Promise<TherapistViewRow[]> {
  const appointmentRows = await listArrivedAppointmentRows(supabase, locationId, range);
  const profiles = therapistProfiles || await listTherapistProfiles(supabase, locationId, range, therapistId);
  const profileById = new Map(profiles.map(profile => [profile.id, profile]));

  return appointmentRows
    .filter(row => {
      if (!row.employee_id) return false;
      if (therapistId && row.employee_id !== therapistId) return false;
      return profileById.has(row.employee_id);
    })
    .map(row => ({
      location_id: row.location_id,
      employee_id: row.employee_id,
      employee_name: row.employee_id ? profileById.get(row.employee_id)?.full_name || 'Unknown therapist' : 'Unassigned',
      patient_id: row.patient_id,
      appointment_start: row.scheduled_at,
      is_completed: true,
      sessions_delivered: 1,
      delivered_hours: deliveredHours(row.scheduled_at, row.end_at),
    }));
}

export async function listArrivedAppointmentRows(
  supabase: any,
  locationId: string,
  range: AnalyticsDateRange
): Promise<ArrivedAppointmentRow[]> {
  const attempts = [
    { employeeColumn: 'employee_id', includeArchivedColumns: true },
    { employeeColumn: 'employee_id', includeArchivedColumns: false },
    { employeeColumn: 'therapist_id', includeArchivedColumns: true },
    { employeeColumn: 'therapist_id', includeArchivedColumns: false },
  ];
  const appointments = new Map<string, ArrivedAppointmentRow>();
  let lastError: any = null;

  for (const attempt of attempts) {
    const selectColumns = `id,location_id,patient_id,${attempt.employeeColumn},scheduled_at,end_at,patient_arrived,did_not_arrive,cancellation_time${
      attempt.includeArchivedColumns ? ',archived,archived_at' : ''
    }`;
    let query = supabase
      .from('appointments')
      .select(selectColumns)
      .gte('scheduled_at', `${range.from}T00:00:00`)
      .lte('scheduled_at', `${range.to}T23:59:59`)
      .eq('patient_arrived', true)
      .or('did_not_arrive.is.null,did_not_arrive.eq.false')
      .is('cancellation_time', null);

    if (locationId && locationId !== 'all') {
      query = query.eq('location_id', locationId);
    }
    if (attempt.includeArchivedColumns) {
      query = query.or('archived.is.null,archived.eq.false').is('archived_at', null);
    }

    const { data, error } = await query;
    if (error) {
      lastError = error;
      if (isMissingTableError(error)) continue;
      throw error;
    }

    for (const row of (data || []) as any[]) {
      const existing = appointments.get(row.id);
      const employeeId = row[attempt.employeeColumn] || null;
      if (existing?.employee_id) continue;
      appointments.set(row.id, {
        id: row.id,
        location_id: row.location_id,
        patient_id: row.patient_id,
        employee_id: employeeId,
        scheduled_at: row.scheduled_at,
        end_at: row.end_at || null,
      });
    }
  }

  if (!appointments.size && lastError && !isMissingTableError(lastError)) {
    throw lastError;
  }

  return [...appointments.values()];
}

function deliveredHours(start: string, end: string | null) {
  if (!end) return 1;
  const startTime = new Date(start).getTime();
  const endTime = new Date(end).getTime();
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) return 1;
  return Math.max((endTime - startTime) / 3600000, 0);
}

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function endMonth(value: string | null | undefined) {
  return value && /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : null;
}

function isVisibleEmployeeStatus(row: EmployeeProfileRow, range: AnalyticsDateRange, legacyTherapist = false) {
  const status = String(row.employee_status || row.status || '').trim().toLowerCase();
  const archivedStatuses = ['archived', 'inactive', 'resigned', 'terminated'];

  if (!archivedStatuses.includes(status)) return true;
  if (legacyTherapist) return false;

  const finalMonth = endMonth(row.end_date);
  return Boolean(finalMonth && finalMonth >= range.from.slice(0, 7));
}

function isDoctorPosition(position: string | null | undefined) {
  const normalized = String(position || '').trim().toLowerCase();
  return /\bdr\b/.test(normalized)
    || normalized.includes('doctor')
    || normalized.includes('physician')
    || normalized.includes('medical officer')
    || normalized.includes('medical doctor');
}

function isTherapistPosition(position: string | null | undefined, legacyTherapist = false) {
  if (isDoctorPosition(position)) return false;
  if (legacyTherapist) return true;

  const normalized = String(position || '').trim().toLowerCase();
  return normalized.includes('therapist')
    || normalized.includes('physio')
    || normalized.includes('rehab')
    || normalized.includes('acupuncture')
    || normalized.includes('sports therapy')
    || normalized.includes('msk')
    || normalized.includes('neuro')
    || normalized.includes('cardiac');
}

function normalizeTherapistProfile(row: EmployeeProfileRow, range: AnalyticsDateRange, legacyTherapist = false): TherapistProfile | null {
  const position = row.position ?? row.specialization ?? null;
  if (!row.id || !row.location_id || !isVisibleEmployeeStatus(row, range, legacyTherapist) || !isTherapistPosition(position, legacyTherapist)) {
    return null;
  }

  return {
    id: row.id,
    full_name: row.full_name || 'Unknown therapist',
    location_id: row.location_id,
    position,
    end_date: row.end_date || null,
  };
}

export async function listTherapistProfiles(supabase: any, locationId: string, range: AnalyticsDateRange, therapistId?: string) {
  const profiles = new Map<string, TherapistProfile>();

  let employeeQuery = supabase
    .from('employees')
    .select('id,full_name,location_id,position,status,employee_status,end_date');

  if (locationId && locationId !== 'all') {
    employeeQuery = employeeQuery.eq('location_id', locationId);
  }
  if (therapistId) {
    employeeQuery = employeeQuery.eq('id', therapistId);
  }

  const employeeResult = await employeeQuery;
  if (!employeeResult.error) {
    for (const row of (employeeResult.data || []) as EmployeeProfileRow[]) {
      const profile = normalizeTherapistProfile(row, range);
      if (profile) profiles.set(profile.id, profile);
    }
  } else if (!isMissingTableError(employeeResult.error)) {
    throw employeeResult.error;
  }

  let legacyQuery = supabase
    .from('therapists')
    .select('id,full_name,location_id,specialization,status');

  if (locationId && locationId !== 'all') {
    legacyQuery = legacyQuery.eq('location_id', locationId);
  }
  if (therapistId) {
    legacyQuery = legacyQuery.eq('id', therapistId);
  }

  const legacyResult = await legacyQuery;
  if (!legacyResult.error) {
    for (const row of (legacyResult.data || []) as EmployeeProfileRow[]) {
      const profile = normalizeTherapistProfile(row, range, true);
      if (profile) profiles.set(profile.id, profile);
    }
  } else if (!isMissingTableError(legacyResult.error)) {
    throw legacyResult.error;
  }

  return [...profiles.values()].sort((a, b) => a.full_name.localeCompare(b.full_name));
}

function monthKey(value: string) {
  return value.slice(0, 7);
}

function selectedMonthKeys(range: AnalyticsDateRange) {
  const keys: string[] = [];
  const current = new Date(Date.UTC(Number(range.from.slice(0, 4)), Number(range.from.slice(5, 7)) - 1, 1));
  const end = new Date(Date.UTC(Number(range.to.slice(0, 4)), Number(range.to.slice(5, 7)) - 1, 1));

  while (current <= end) {
    keys.push(`${current.getUTCFullYear()}-${String(current.getUTCMonth() + 1).padStart(2, '0')}`);
    current.setUTCMonth(current.getUTCMonth() + 1);
  }

  return keys.length ? keys : [range.from.slice(0, 7)];
}

async function listLocationNames(supabase: any, locationIds: string[]) {
  const names = new Map<string, string>();
  const ids = unique(locationIds.filter(Boolean));
  if (!ids.length) return names;

  const { data, error } = await supabase
    .from('locations')
    .select('id,name')
    .in('id', ids);

  if (error) throw error;

  for (const row of (data || []) as LocationRow[]) {
    names.set(row.id, row.name || 'Unknown location');
  }

  return names;
}

function monthlyByLocation(
  rows: TherapistViewRow[],
  locationNames: Map<string, string>,
  therapistProfiles: TherapistProfile[],
  range: AnalyticsDateRange
): TherapistMonthlyLocationPerformance[] {
  const grouped = new Map<string, {
    location_id: string;
    location_name: string;
    month: string;
    delivered_sessions: number;
    delivered_hours: number;
    patients: Set<string>;
  }>();

  for (const row of rows.filter(item => item.is_completed)) {
    const month = monthKey(row.appointment_start);
    const key = `${month}:${row.location_id}`;
    const current = grouped.get(key) || {
      location_id: row.location_id,
      location_name: locationNames.get(row.location_id) || 'Unknown location',
      month,
      delivered_sessions: 0,
      delivered_hours: 0,
      patients: new Set<string>(),
    };

    current.delivered_sessions += numeric(row.sessions_delivered);
    current.delivered_hours += numeric(row.delivered_hours);
    current.patients.add(row.patient_id);
    grouped.set(key, current);
  }

  const therapistCountByLocation = new Map<string, number>();
  for (const profile of therapistProfiles) {
    therapistCountByLocation.set(profile.location_id, (therapistCountByLocation.get(profile.location_id) || 0) + 1);
  }

  for (const row of rows) {
    if (!therapistCountByLocation.has(row.location_id)) {
      therapistCountByLocation.set(row.location_id, 0);
    }
  }

  for (const month of selectedMonthKeys(range)) {
    for (const locationId of therapistCountByLocation.keys()) {
      const key = `${month}:${locationId}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          location_id: locationId,
          location_name: locationNames.get(locationId) || 'Unknown location',
          month,
          delivered_sessions: 0,
          delivered_hours: 0,
          patients: new Set<string>(),
        });
      }
    }
  }

  return [...grouped.values()]
    .map(row => {
      const capacitySessions = (therapistCountByLocation.get(row.location_id) || 0) * MONTHLY_SESSION_CAPACITY;
      return {
        location_id: row.location_id,
        location_name: row.location_name,
        month: row.month,
        delivered_sessions: round(row.delivered_sessions),
        capacity_sessions: capacitySessions,
        productivity_rate: percent(row.delivered_sessions, capacitySessions),
        delivered_hours: round(row.delivered_hours),
        unique_patients: row.patients.size,
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month) || a.location_name.localeCompare(b.location_name));
}

export async function getTherapistPerformance(
  locationId: string,
  range: AnalyticsDateRange,
  therapistId?: string
): Promise<TherapistPerformanceRow[]> {
  const supabase = createAdminClient();
  const capacityDays = selectedMonthCount(range) * WORKING_DAYS_PER_MONTH;
  const monthsCount = selectedMonthCount(range);
  const maxCapacity = monthsCount * MONTHLY_SESSION_CAPACITY;
  const therapistProfiles = await listTherapistProfiles(supabase, locationId, range, therapistId);
  const therapistNameMap = new Map(therapistProfiles.map(profile => [normalizeName(profile.full_name), profile]));

  // 1. Fetch arrived appointments from practitioner productivity view.
  const apptRowsPromise = fetchPerformanceData(supabase, locationId, range, therapistId, therapistProfiles);

  // 2. Fetch invoice items: only filter by Date Range
  let itemQuery: any = supabase
    .from('mv_invoice_item_analytics')
    .select('payments_applied,practitioner')
    .gte('invoice_date', range.from)
    .lte('invoice_date', range.to);

  const [apptRows, itemResult] = await Promise.all([
    apptRowsPromise,
    itemQuery,
  ]);

  if (itemResult.error) throw itemResult.error;

  const itemRows = (itemResult.data || []) as Array<{ payments_applied: unknown; practitioner: string | null }>;

  // 3. Sum invoice item payments_applied by practitioner name in memory
  const revenueByPractitionerName = new Map<string, number>();
  for (const row of itemRows) {
    const practitioner = row.practitioner || 'Unassigned';
    const norm = normalizeName(practitioner);
    const current = revenueByPractitionerName.get(norm) || 0;
    revenueByPractitionerName.set(norm, current + numeric(row.payments_applied));
  }

  // 4. Group appointments by normalized practitioner name
  const byTherapistName = new Map<string, TherapistViewRow[]>();
  for (const row of apptRows) {
    const nameKey = normalizeName(row.employee_name || 'Unassigned');
    byTherapistName.set(nameKey, [...(byTherapistName.get(nameKey) || []), row]);
  }

  const processedNames = new Set<string>();

  // 5. Correlate appointments with in-memory revenue
  const appointmentRows = [...byTherapistName.entries()]
    .map(([nameNorm, therapistRows]) => {
      const first = therapistRows[0];
      const arrivedRows = therapistRows.filter(row => row.is_completed);
      const patientCounts = new Map<string, number>();

      for (const row of arrivedRows) {
        patientCounts.set(row.patient_id, (patientCounts.get(row.patient_id) || 0) + 1);
      }

      const completedSessions = arrivedRows.reduce((total, row) => total + numeric(row.sessions_delivered), 0);
      const deliveredHours = arrivedRows.reduce((total, row) => total + numeric(row.delivered_hours), 0);
      
      // Match revenue by normalized practitioner name
      const revenue = revenueByPractitionerName.get(nameNorm) || 0;
      const rebookedPatients = [...patientCounts.values()].filter(count => count > 1).length;

      processedNames.add(nameNorm);

      return {
        therapist_id: first.employee_id,
        therapist_name: first.employee_name || 'Unassigned',
        completed_sessions: round(completedSessions),
        capacity_sessions: maxCapacity,
        delivered_hours: round(deliveredHours),
        unique_patients: patientCounts.size,
        working_days: capacityDays,
        utilization_rate: percent(completedSessions, maxCapacity),
        rebooking_rate: percent(rebookedPatients, patientCounts.size),
        revenue: round(revenue),
        avg_revenue_per_session: round(safeDivide(revenue, completedSessions)),
        hour_efficiency: round(safeDivide(deliveredHours, completedSessions), 2),
        abr: null,
      };
    });

  // 6. Handle revenue-only practitioners (those with revenue but no appointments in the period)
  const revenueOnlyRows = [...revenueByPractitionerName.entries()]
    .filter(([nameNorm]) => !processedNames.has(nameNorm) && nameNorm !== 'unassigned' && therapistNameMap.has(nameNorm))
    .map(([nameNorm, revenue]) => {
      const profile = therapistNameMap.get(nameNorm);
      const originalName = profile?.full_name || 'Unassigned';

      return {
        therapist_id: profile?.id || null,
        therapist_name: originalName || 'Unassigned',
        completed_sessions: 0,
        capacity_sessions: maxCapacity,
        delivered_hours: 0,
        unique_patients: 0,
        working_days: capacityDays,
        utilization_rate: 0,
        rebooking_rate: 0,
        revenue: round(revenue),
        avg_revenue_per_session: 0,
        hour_efficiency: 0,
        abr: null,
      };
    });

  // Combine and sort by completed sessions descending
  const combined = [...appointmentRows, ...revenueOnlyRows];

  // Apply optional therapistId filter on processed results
  const filtered = therapistId
    ? combined.filter(row => row.therapist_id === therapistId)
    : combined;

  return filtered.sort((a, b) => b.completed_sessions - a.completed_sessions);
}

export async function getTherapistPerformanceDashboard(
  locationId: string,
  range: AnalyticsDateRange,
  therapistId?: string
): Promise<TherapistPerformanceDashboard> {
  const supabase = createAdminClient();
  const therapistProfiles = await listTherapistProfiles(supabase, locationId, range, therapistId);
  const [rows, apptRows] = await Promise.all([
    getTherapistPerformance(locationId, range, therapistId),
    fetchPerformanceData(supabase, locationId, range, therapistId, therapistProfiles),
  ]);
  const locationNames = await listLocationNames(supabase, [
    ...apptRows.map(row => row.location_id),
    ...therapistProfiles.map(profile => profile.location_id),
  ]);

  return {
    rows,
    monthly_by_location: monthlyByLocation(apptRows, locationNames, therapistProfiles, range),
    practitioner_comparison: [...rows].sort((a, b) => b.completed_sessions - a.completed_sessions || a.therapist_name.localeCompare(b.therapist_name)),
  };
}
