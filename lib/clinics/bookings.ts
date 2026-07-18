import { AuthUser } from '../../types/auth';
import {
  ClinicBookingPoint,
  ClinicBookings,
  ClinicDateRange,
  ClinicGranularity,
  ClinicLocation,
  ClinicLocationSummary,
  ClinicNetworkOverview,
  ClinicStatusTotals,
} from '../../types/clinics';
import { NotFoundError } from '../api/errors';
import { dateFromIso, percent, toIsoDate } from '../analytics/helpers';
import { createAdminClient } from '../supabase/server';

export const DEFAULT_SLOTS_PER_DAY = 8;

export type AppointmentRow = {
  employee_id: string | null;
  location_id: string;
  scheduled_at: string;
  status: 'completed' | 'cancelled' | 'no_show';
};

type LocationRow = ClinicLocation & {
  status?: string;
};

type EmployeeRow = {
  id: string;
  location_id: string;
  status: string;
};

export type CapacityRow = {
  employee_id: string | null;
  location_id: string;
  slots_per_day: number;
  effective_from: string;
};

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

export async function getClinicNetworkOverview(user: AuthUser, range: ClinicDateRange): Promise<ClinicNetworkOverview> {
  const locations = await listVisibleLocations(user);
  if (!locations.length) {
    return { date_range: range, locations: [] };
  }

  const locationIds = locations.map(location => location.id);
  const [appointments, employees, capacities] = await Promise.all([
    listAppointments(locationIds, range),
    listEmployees(locationIds),
    listCapacitySettings(locationIds, range),
  ]);
  const days = countRangeDays(range);
  const appointmentMap = groupBy(appointments, appointment => appointment.location_id);
  const employeeMap = groupBy(employees, employee => employee.location_id);

  return {
    date_range: range,
    locations: locations
      .map(location => summarizeLocation(
        location,
        appointmentMap.get(location.id) || [],
        employeeMap.get(location.id) || [],
        capacities,
        days
      ))
      .sort((a, b) => b.booking_pressure_rate - a.booking_pressure_rate || a.name.localeCompare(b.name)),
  };
}

export async function getClinicBookings(
  user: AuthUser,
  locationId: string,
  range: ClinicDateRange,
  granularity: ClinicGranularity
): Promise<ClinicBookings> {
  let location: ClinicLocation;
  let appointments: AppointmentRow[];

  if (locationId === 'all') {
    location = { id: 'all', name: 'All Locations', address: null, timezone: null };
    const locations = await listVisibleLocations(user);
    const locationIds = locations.map(loc => loc.id);
    appointments = await listAppointments(locationIds, range);
  } else {
    const [locData, apptsData] = await Promise.all([
      getLocation(locationId),
      listAppointments([locationId], range),
    ]);
    location = locData;
    appointments = apptsData;
  }
  const trend = new Map<string, ClinicBookingPoint>();

  for (const appointment of appointments) {
    const periodStart = getPeriodStart(appointment.scheduled_at.slice(0, 10), granularity);
    const existing = trend.get(periodStart) || {
      period_start: periodStart,
      label: getPeriodLabel(periodStart, granularity),
      bookings: 0,
      completed: 0,
      cancelled: 0,
      no_show: 0,
    };

    trend.set(periodStart, addAppointment(existing, appointment));
  }

  return {
    date_range: range,
    granularity,
    location,
    totals: appointments.reduce<ClinicStatusTotals>((totals, appointment) => addAppointment(totals, appointment), emptyTotals()),
    trend: [...trend.values()].sort((a, b) => a.period_start.localeCompare(b.period_start)),
  };
}

export async function listVisibleLocations(user: AuthUser): Promise<ClinicLocation[]> {
  const supabase = createAdminClient() as any;
  let query = supabase
    .from('locations')
    .select('id,name,address,timezone,status')
    .order('name', { ascending: true });

  if (user.role !== 'super_admin') {
    query = query.eq('id', user.location_id);
  }

  const { data, error } = await query;
  if (error) throw error;

  return ((data || []) as LocationRow[])
    .filter(location => location.status !== 'inactive')
    .map(({ id, name, address, timezone }) => ({ id, name, address, timezone }));
}

export async function getLocation(locationId: string): Promise<ClinicLocation> {
  const supabase = createAdminClient() as any;
  const { data, error } = await supabase
    .from('locations')
    .select('id,name,address,timezone')
    .eq('id', locationId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new NotFoundError('Clinic location not found.');
  return data as ClinicLocation;
}

export async function listAppointments(locationIds: string[], range: ClinicDateRange): Promise<AppointmentRow[]> {
  if (!locationIds.length) return [];

  const supabase = createAdminClient() as any;
  const { data, error } = await supabase
    .from('appointments')
    .select('location_id,employee_id,scheduled_at,status')
    .in('location_id', locationIds)
    .gte('scheduled_at', `${range.from}T00:00:00`)
    .lte('scheduled_at', `${range.to}T23:59:59`);

  if (error) {
    if (!isMissingSchemaError(error)) throw error;

    const fallback = await supabase
      .from('appointments')
      .select('location_id,therapist_id,scheduled_at,status')
      .in('location_id', locationIds)
      .gte('scheduled_at', `${range.from}T00:00:00`)
      .lte('scheduled_at', `${range.to}T23:59:59`);

    if (fallback.error) throw fallback.error;
    return (fallback.data || []).map((appointment: any) => ({
      employee_id: appointment.therapist_id,
      location_id: appointment.location_id,
      scheduled_at: appointment.scheduled_at,
      status: appointment.status,
    })) as AppointmentRow[];
  }

  return (data || []) as AppointmentRow[];
}

export async function listEmployees(locationIds: string[]): Promise<EmployeeRow[]> {
  if (!locationIds.length) return [];

  const supabase = createAdminClient() as any;
  const { data, error } = await supabase
    .from('employees')
    .select('id,location_id,status')
    .in('location_id', locationIds)
    .eq('status', 'active');

  if (error) {
    if (!isMissingSchemaError(error)) throw error;

    const fallback = await supabase
      .from('therapists')
      .select('id,location_id,status')
      .in('location_id', locationIds)
      .eq('status', 'active');

    if (fallback.error) {
      if (isMissingSchemaError(fallback.error)) return [];
      throw fallback.error;
    }
    return (fallback.data || []) as EmployeeRow[];
  }

  return (data || []) as EmployeeRow[];
}

export async function listCapacitySettings(locationIds: string[], range: ClinicDateRange): Promise<CapacityRow[]> {
  if (!locationIds.length) return [];

  const supabase = createAdminClient() as any;
  const { data, error } = await supabase
    .from('clinic_capacity_settings')
    .select('location_id,employee_id,slots_per_day,effective_from')
    .in('location_id', locationIds)
    .lte('effective_from', range.to)
    .or(`effective_to.is.null,effective_to.gte.${range.from}`)
    .order('effective_from', { ascending: false });

  if (error) {
    if (!isMissingSchemaError(error)) throw error;

    const fallback = await supabase
      .from('clinic_capacity_settings')
      .select('location_id,therapist_id,slots_per_day,effective_from')
      .in('location_id', locationIds)
      .lte('effective_from', range.to)
      .or(`effective_to.is.null,effective_to.gte.${range.from}`)
      .order('effective_from', { ascending: false });

    if (fallback.error) throw fallback.error;
    return (fallback.data || []).map((capacity: any) => ({
      employee_id: capacity.therapist_id,
      location_id: capacity.location_id,
      slots_per_day: capacity.slots_per_day,
      effective_from: capacity.effective_from,
    })) as CapacityRow[];
  }

  return (data || []) as CapacityRow[];
}

export function capacitySlotsPerDay(capacities: CapacityRow[], locationId: string, employeeId?: string | null) {
  const employeeCapacity = employeeId
    ? capacities.find(capacity => capacity.location_id === locationId && capacity.employee_id === employeeId)
    : undefined;
  const clinicCapacity = capacities.find(capacity => capacity.location_id === locationId && !capacity.employee_id);
  return Number(employeeCapacity?.slots_per_day || clinicCapacity?.slots_per_day || DEFAULT_SLOTS_PER_DAY);
}

export function countRangeDays(range: ClinicDateRange) {
  const start = dateFromIso(range.from);
  const end = dateFromIso(range.to);
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
}

export function emptyTotals(): ClinicStatusTotals {
  return { bookings: 0, completed: 0, cancelled: 0, no_show: 0 };
}

export function addAppointment<T extends ClinicStatusTotals>(
  totals: T,
  appointment: { status: 'completed' | 'cancelled' | 'no_show' }
): T {
  const next = {
    ...totals,
    bookings: totals.bookings + 1,
  };

  if (appointment.status === 'completed') next.completed += 1;
  if (appointment.status === 'cancelled') next.cancelled += 1;
  if (appointment.status === 'no_show') next.no_show += 1;
  return next;
}

export function summarizeLocation(
  location: ClinicLocation,
  appointments: AppointmentRow[],
  therapists: EmployeeRow[],
  capacities: CapacityRow[],
  days: number
): ClinicLocationSummary {
  const totals = appointments.reduce<ClinicStatusTotals>((result, appointment) => addAppointment(result, appointment), emptyTotals());
  const therapistsById = new Map(therapists.map(therapist => [therapist.id, therapist]));
  for (const appointment of appointments) {
    if (appointment.employee_id && !therapistsById.has(appointment.employee_id)) {
      therapistsById.set(appointment.employee_id, {
        id: appointment.employee_id,
        location_id: location.id,
        status: 'active',
      });
    }
  }

  const therapistValues = [...therapistsById.values()];
  const therapistCount = Math.max(therapistValues.length, appointments.length ? 1 : 0);
  const capacitySlots = therapistValues.length
    ? therapistValues.reduce((total, therapist) => total + capacitySlotsPerDay(capacities, location.id, therapist.id) * days, 0)
    : therapistCount * capacitySlotsPerDay(capacities, location.id) * days;

  return {
    ...location,
    ...totals,
    therapist_count: therapistValues.length,
    capacity_slots: capacitySlots,
    available_slots: Math.max(0, capacitySlots - totals.bookings),
    booking_pressure_rate: percent(totals.bookings, capacitySlots),
    completed_utilization_rate: percent(totals.completed, capacitySlots),
  };
}

function getPeriodStart(date: string, granularity: ClinicGranularity) {
  const value = dateFromIso(date);

  if (granularity === 'month') {
    return toIsoDate(new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), 1)));
  }

  if (granularity === 'week') {
    const mondayOffset = (value.getUTCDay() + 6) % 7;
    value.setUTCDate(value.getUTCDate() - mondayOffset);
  }

  return toIsoDate(value);
}

function getPeriodLabel(periodStart: string, granularity: ClinicGranularity) {
  const value = dateFromIso(periodStart);
  if (granularity === 'month') {
    return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(value);
  }

  if (granularity === 'week') {
    return `Week of ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(value)}`;
  }

  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(value);
}

function groupBy<T>(rows: T[], getKey: (row: T) => string) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = getKey(row);
    map.set(key, [...(map.get(key) || []), row]);
  }
  return map;
}
