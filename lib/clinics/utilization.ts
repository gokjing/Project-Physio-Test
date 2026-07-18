import {
  ClinicDateRange,
  ClinicLocation,
  ClinicLocationSummary,
  ClinicStatusTotals,
  ClinicTherapistUtilization,
  ClinicUtilization,
} from '../../types/clinics';
import { AuthUser } from '../../types/auth';
import { percent } from '../analytics/helpers';
import { createAdminClient } from '../supabase/server';
import {
  addAppointment,
  capacitySlotsPerDay,
  countRangeDays,
  emptyTotals,
  getLocation,
  listAppointments,
  listCapacitySettings,
  listVisibleLocations,
  summarizeLocation,
  AppointmentRow,
  CapacityRow,
} from './bookings';

type TherapistProfile = {
  id: string;
  location_id: string;
  full_name: string;
  status: string;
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

export async function getClinicUtilization(
  user: AuthUser,
  locationId: string,
  range: ClinicDateRange,
  therapistId?: string
): Promise<ClinicUtilization> {
  let location: ClinicLocation;
  let appointments: AppointmentRow[];
  let employees: TherapistProfile[];
  let capacities: CapacityRow[];

  if (locationId === 'all') {
    location = { id: 'all', name: 'All Locations', address: null, timezone: null };
    const locationsList = await listVisibleLocations(user);
    const locationIds = locationsList.map(loc => loc.id);

    const supabase = createAdminClient() as any;
    let query = supabase
      .from('employees')
      .select('id,location_id,full_name,status')
      .in('location_id', locationIds)
      .eq('status', 'active')
      .order('full_name', { ascending: true });

    if (therapistId) {
      query = query.eq('id', therapistId);
    }

    const { data: empData, error: empError } = await query;
    if (empError) {
      if (empError.code === '42P01' || empError.message?.includes('does not exist')) {
        let fallbackQuery = supabase
          .from('therapists')
          .select('id,location_id,full_name,status')
          .in('location_id', locationIds)
          .eq('status', 'active')
          .order('full_name', { ascending: true });
        if (therapistId) fallbackQuery = fallbackQuery.eq('id', therapistId);
        const fbRes = await fallbackQuery;
        if (fbRes.error) throw fbRes.error;
        employees = (fbRes.data || []) as TherapistProfile[];
      } else {
        throw empError;
      }
    } else {
      employees = (empData || []) as TherapistProfile[];
    }

    const [apptsData, capacitiesData] = await Promise.all([
      listAppointments(locationIds, range),
      listCapacitySettings(locationIds, range),
    ]);
    appointments = apptsData;
    capacities = capacitiesData;
  } else {
    const [locData, apptsData, employeesData, capacitiesData] = await Promise.all([
      getLocation(locationId),
      listAppointments([locationId], range),
      listEmployeeProfiles(locationId, therapistId),
      listCapacitySettings([locationId], range),
    ]);
    location = locData;
    appointments = apptsData;
    employees = employeesData;
    capacities = capacitiesData;
  }

  const activeEmployees = employees.map(employee => ({
    id: employee.id,
    location_id: employee.location_id,
    status: employee.status,
  }));
  const days = countRangeDays(range);
  const visibleAppointments = therapistId
    ? appointments.filter(appointment => appointment.employee_id === therapistId)
    : appointments;

  let clinic: ClinicLocationSummary;
  if (locationId === 'all') {
    const locationsList = await listVisibleLocations(user);
    const locationSummaries = locationsList.map(loc => {
      const locAppts = appointments.filter(a => a.location_id === loc.id);
      const locEmps = activeEmployees.filter(e => e.location_id === loc.id);
      return summarizeLocation(loc, locAppts, locEmps, capacities, days);
    });

    const combinedTotals = locationSummaries.reduce<ClinicStatusTotals>(
      (acc, curr) => ({
        bookings: acc.bookings + curr.bookings,
        completed: acc.completed + curr.completed,
        cancelled: acc.cancelled + curr.cancelled,
        no_show: acc.no_show + curr.no_show,
      }),
      { bookings: 0, completed: 0, cancelled: 0, no_show: 0 }
    );
    const totalTherapists = locationSummaries.reduce((acc, curr) => acc + curr.therapist_count, 0);
    const totalCapacity = locationSummaries.reduce((acc, curr) => acc + curr.capacity_slots, 0);
    const totalAvailable = locationSummaries.reduce((acc, curr) => acc + curr.available_slots, 0);

    clinic = {
      ...location,
      ...combinedTotals,
      therapist_count: totalTherapists,
      capacity_slots: totalCapacity,
      available_slots: totalAvailable,
      booking_pressure_rate: percent(combinedTotals.bookings, totalCapacity),
      completed_utilization_rate: percent(combinedTotals.completed, totalCapacity),
    };
  } else {
    clinic = summarizeLocation(location, visibleAppointments, activeEmployees, capacities, days);
  }

  const appointmentMap = new Map<string | null, typeof appointments>();
  for (const appointment of visibleAppointments) {
    const key = appointment.employee_id;
    appointmentMap.set(key, [...(appointmentMap.get(key) || []), appointment]);
  }

  const rows = employees.map(employee => summarizeTherapist(
    employee.id,
    employee.full_name,
    appointmentMap.get(employee.id) || [],
    capacitySlotsPerDay(capacities, employee.location_id, employee.id),
    days
  ));

  if (appointmentMap.has(null)) {
    rows.push(summarizeTherapist(null, 'Unassigned', appointmentMap.get(null) || [], capacitySlotsPerDay(capacities, locationId), days));
  }

  return {
    date_range: range,
    location,
    clinic,
    therapists: rows.sort((a, b) => b.booking_pressure_rate - a.booking_pressure_rate || b.bookings - a.bookings),
  };
}

async function listEmployeeProfiles(locationId: string, therapistId?: string): Promise<TherapistProfile[]> {
  const supabase = createAdminClient() as any;
  let query = supabase
    .from('employees')
    .select('id,location_id,full_name,status')
    .eq('location_id', locationId)
    .eq('status', 'active')
    .order('full_name', { ascending: true });

  if (therapistId) {
    query = query.eq('id', therapistId);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingSchemaError(error)) {
      return listTherapistProfiles(supabase, locationId, therapistId);
    }
    throw error;
  }

  return (data || []) as TherapistProfile[];
}

async function listTherapistProfiles(supabase: any, locationId: string, therapistId?: string): Promise<TherapistProfile[]> {
  let query = supabase
    .from('therapists')
    .select('id,location_id,full_name,status')
    .eq('location_id', locationId)
    .eq('status', 'active')
    .order('full_name', { ascending: true });

  if (therapistId) {
    query = query.eq('id', therapistId);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }

  return (data || []) as TherapistProfile[];
}

function summarizeTherapist(
  therapistId: string | null,
  therapistName: string,
  appointments: Array<{ status: 'completed' | 'cancelled' | 'no_show' }>,
  slotsPerDay: number,
  days: number
): ClinicTherapistUtilization {
  const totals = appointments.reduce<ClinicStatusTotals>((result, appointment) => addAppointment(result, appointment), emptyTotals());
  const capacitySlots = slotsPerDay * days;

  return {
    therapist_id: therapistId,
    therapist_name: therapistName,
    ...totals,
    slots_per_day: slotsPerDay,
    capacity_slots: capacitySlots,
    available_slots: Math.max(0, capacitySlots - totals.bookings),
    booking_pressure_rate: percent(totals.bookings, capacitySlots),
    completed_utilization_rate: percent(totals.completed, capacitySlots),
  };
}
