import { AuthUser } from '../../types/auth';
import {
  BacklogLevel,
  BacklogPatient,
  BacklogTherapistDelivery,
  ClinicBacklog,
  ClinicLocation,
} from '../../types/clinics';
import { createAdminClient } from '../supabase/server';
import { listVisibleLocations } from './bookings';

export type ClinicBacklogQuery = {
  location_id?: string | 'all';
  q?: string;
  min_remaining: number;
};

type SoldSessionRow = {
  location_id: string;
  patient_id: string | null;
  sessions_sold: number | string | null;
};

type ArrivedAppointmentRow = {
  location_id: string;
  patient_id: string;
  employee_id: string | null;
  scheduled_at: string;
};

type PatientRow = {
  id: string;
  location_id: string;
  patient_code: string;
  first_name: string | null;
  last_name: string | null;
};

type EmployeeRow = {
  id: string;
  full_name: string | null;
  position?: string | null;
  department?: string | null;
  specialization?: string | null;
};

type PatientAccumulator = {
  id: string;
  location_id: string;
  authorized_sessions: number;
  completed_sessions: number;
  last_session_date: string | null;
  therapists: Map<string, BacklogTherapistDelivery>;
};

export async function getClinicBacklog(
  user: AuthUser,
  query: ClinicBacklogQuery
): Promise<ClinicBacklog> {
  const visibleLocations = await listVisibleLocations(user);
  const locations = filterLocations(visibleLocations, query.location_id);
  const locationIds = locations.map(location => location.id);

  if (!locationIds.length) {
    return { locations: [], patients: [] };
  }

  const supabase = createAdminClient() as any;
  const [soldRows, appointmentRows] = await Promise.all([
    listSoldSessionRows(supabase, locationIds),
    listArrivedAppointmentRows(supabase, locationIds),
  ]);

  const accumulators = buildPatientBacklog(soldRows, appointmentRows);
  const patientIds = [...accumulators.keys()];
  const employeeIds = unique(
    appointmentRows
      .map(row => row.employee_id)
      .filter((id): id is string => Boolean(id))
  );

  const [patients, employees] = await Promise.all([
    listPatients(supabase, patientIds),
    listEmployees(supabase, employeeIds),
  ]);

  const locationById = new Map(locations.map(location => [location.id, location]));
  const patientById = new Map(patients.map(patient => [patient.id, patient]));
  const employeeById = new Map(employees.map(employee => [employee.id, employee]));
  const minRemaining = query.min_remaining ?? 1;

  const allPatients = [...accumulators.values()]
    .map(accumulator => toBacklogPatient(accumulator, patientById, employeeById, locationById))
    .filter((patient): patient is BacklogPatient => Boolean(patient))
    .filter(patient => patient.remaining_sessions >= minRemaining)
    .sort(sortBacklogPatients);

  const search = (query.q || '').trim().toLowerCase();
  const filteredPatients = search
    ? allPatients.filter(patient => (
      patient.name.toLowerCase().includes(search) ||
      patient.patient_code.toLowerCase().includes(search) ||
      patient.location_name.toLowerCase().includes(search)
    ))
    : allPatients;

  return {
    locations: summarizeLocations(locations, allPatients),
    patients: filteredPatients,
  };
}

async function listSoldSessionRows(supabase: any, locationIds: string[]): Promise<SoldSessionRow[]> {
  const { data, error } = await supabase
    .from('mv_invoice_item_analytics')
    .select('location_id,patient_id,sessions_sold')
    .in('location_id', locationIds)
    .eq('analytics_category', 'service');

  if (error) throw error;
  return (data || []) as SoldSessionRow[];
}

async function listArrivedAppointmentRows(
  supabase: any,
  locationIds: string[]
): Promise<ArrivedAppointmentRow[]> {
  const attempts = [
    { employeeColumn: 'employee_id', includeArchivedColumns: true },
    { employeeColumn: 'employee_id', includeArchivedColumns: false },
    { employeeColumn: 'therapist_id', includeArchivedColumns: true },
    { employeeColumn: 'therapist_id', includeArchivedColumns: false },
  ];

  let lastError: any = null;

  for (const attempt of attempts) {
    const selectColumns = `location_id,patient_id,${attempt.employeeColumn},scheduled_at,patient_arrived${
      attempt.includeArchivedColumns ? ',archived,archived_at' : ''
    }`;
    let request = supabase
      .from('appointments')
      .select(selectColumns)
      .in('location_id', locationIds)
      .eq('patient_arrived', true);

    if (attempt.includeArchivedColumns) {
      request = request.or('archived.is.null,archived.eq.false').is('archived_at', null);
    }

    const { data, error } = await request;
    if (!error) {
      return ((data || []) as any[]).map(row => ({
        location_id: row.location_id,
        patient_id: row.patient_id,
        employee_id: row.employee_id || row.therapist_id || null,
        scheduled_at: row.scheduled_at,
      }));
    }

    lastError = error;
    if (!isMissingSchemaError(error)) {
      throw error;
    }
  }

  throw lastError;
}

async function listPatients(supabase: any, patientIds: string[]): Promise<PatientRow[]> {
  if (!patientIds.length) return [];

  const { data, error } = await supabase
    .from('patients')
    .select('id,location_id,patient_code,first_name,last_name')
    .in('id', patientIds);

  if (error) throw error;
  return (data || []) as PatientRow[];
}

async function listEmployees(supabase: any, employeeIds: string[]): Promise<EmployeeRow[]> {
  if (!employeeIds.length) return [];

  const employees = await supabase
    .from('employees')
    .select('id,full_name,position,department')
    .in('id', employeeIds);

  if (!employees.error) {
    return (employees.data || []) as EmployeeRow[];
  }

  if (!isMissingSchemaError(employees.error)) {
    throw employees.error;
  }

  const therapists = await supabase
    .from('therapists')
    .select('id,full_name,specialization')
    .in('id', employeeIds);

  if (therapists.error) throw therapists.error;
  return (therapists.data || []) as EmployeeRow[];
}

function buildPatientBacklog(
  soldRows: SoldSessionRow[],
  appointmentRows: ArrivedAppointmentRow[]
) {
  const patients = new Map<string, PatientAccumulator>();

  for (const row of soldRows) {
    if (!row.patient_id) continue;
    const current = ensurePatientAccumulator(patients, row.patient_id, row.location_id);
    current.authorized_sessions += numeric(row.sessions_sold);
  }

  for (const row of appointmentRows) {
    const current = ensurePatientAccumulator(patients, row.patient_id, row.location_id);
    current.completed_sessions += 1;
    current.last_session_date = maxIsoDate(current.last_session_date, row.scheduled_at);

    const therapistKey = row.employee_id || 'unassigned';
    const existing = current.therapists.get(therapistKey) || {
      therapist_id: row.employee_id,
      therapist_name: row.employee_id ? 'Unknown therapist' : 'Unassigned',
      role: null,
      completed_sessions: 0,
      last_session_date: null,
    };

    existing.completed_sessions += 1;
    existing.last_session_date = maxIsoDate(existing.last_session_date, row.scheduled_at);
    current.therapists.set(therapistKey, existing);
  }

  return patients;
}

function ensurePatientAccumulator(
  patients: Map<string, PatientAccumulator>,
  patientId: string,
  locationId: string
) {
  let current = patients.get(patientId);
  if (!current) {
    current = {
      id: patientId,
      location_id: locationId,
      authorized_sessions: 0,
      completed_sessions: 0,
      last_session_date: null,
      therapists: new Map(),
    };
    patients.set(patientId, current);
  }
  return current;
}

function toBacklogPatient(
  accumulator: PatientAccumulator,
  patients: Map<string, PatientRow>,
  employees: Map<string, EmployeeRow>,
  locations: Map<string, ClinicLocation>
): BacklogPatient | null {
  const patient = patients.get(accumulator.id);
  const location = locations.get(accumulator.location_id);
  if (!patient || !location) return null;

  const authorizedSessions = roundSessions(accumulator.authorized_sessions);
  const completedSessions = roundSessions(accumulator.completed_sessions);

  return {
    id: accumulator.id,
    patient_code: patient.patient_code,
    name: patientName(patient),
    location_id: accumulator.location_id,
    location_name: location.name,
    authorized_sessions: authorizedSessions,
    completed_sessions: completedSessions,
    remaining_sessions: roundSessions(Math.max(0, authorizedSessions - completedSessions)),
    last_session_date: accumulator.last_session_date,
    therapists: [...accumulator.therapists.values()]
      .map(delivery => hydrateTherapist(delivery, employees))
      .sort((a, b) => b.completed_sessions - a.completed_sessions || a.therapist_name.localeCompare(b.therapist_name)),
  };
}

function hydrateTherapist(
  delivery: BacklogTherapistDelivery,
  employees: Map<string, EmployeeRow>
): BacklogTherapistDelivery {
  if (!delivery.therapist_id) return delivery;

  const employee = employees.get(delivery.therapist_id);
  if (!employee) return delivery;

  return {
    ...delivery,
    therapist_name: employee.full_name || delivery.therapist_name,
    role: employee.position || employee.department || employee.specialization || null,
  };
}

function summarizeLocations(locations: ClinicLocation[], patients: BacklogPatient[]) {
  return locations.map(location => {
    const locationPatients = patients.filter(patient => patient.location_id === location.id);
    const remaining = roundSessions(locationPatients.reduce((sum, patient) => sum + patient.remaining_sessions, 0));
    const average = locationPatients.length ? roundSessions(remaining / locationPatients.length) : 0;

    return {
      ...location,
      remaining_sessions: remaining,
      active_patients: locationPatients.length,
      average_remaining_sessions: average,
      backlog_level: backlogLevel(remaining, average),
    };
  }).sort((a, b) => b.remaining_sessions - a.remaining_sessions || a.name.localeCompare(b.name));
}

function filterLocations(locations: ClinicLocation[], locationId?: string | 'all') {
  if (!locationId || locationId === 'all') return locations;
  return locations.filter(location => location.id === locationId);
}

function patientName(patient: PatientRow) {
  const fullName = [patient.first_name, patient.last_name].filter(Boolean).join(' ').trim();
  return fullName || patient.patient_code;
}

function sortBacklogPatients(a: BacklogPatient, b: BacklogPatient) {
  return b.remaining_sessions - a.remaining_sessions || a.name.localeCompare(b.name);
}

function backlogLevel(remainingSessions: number, averageRemaining: number): BacklogLevel {
  if (remainingSessions >= 100 || averageRemaining >= 10) return 'high';
  if (remainingSessions >= 40 || averageRemaining >= 5) return 'medium';
  return 'low';
}

function maxIsoDate(current: string | null, nextDateTime: string) {
  const next = nextDateTime.slice(0, 10);
  if (!current || next > current) return next;
  return current;
}

function numeric(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function roundSessions(value: number) {
  return Math.round(value * 10) / 10;
}

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function isMissingSchemaError(error: any): boolean {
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
