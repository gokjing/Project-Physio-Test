import { NotFoundError } from '../api/errors';
import { createClient } from '../supabase/server';
import { Employee, EmployeePayload, EmployeeStatus } from '../../types/hr';

const EMPLOYEE_COLUMNS = [
  'id',
  'location_id',
  'employee_code',
  'full_name',
  'position',
  'status',
  'phone',
  'email',
  'address',
  'employment_type',
  'start_date',
  'end_date',
  'employee_status',
  'manager_id',
  'emergency_contact_name',
  'emergency_contact_phone',
  'notes',
  'created_at',
  'updated_at',
  'user_id',
  'annual_leave_entitlement',
  'cv_url',
  'cv_name',
].join(',');

const THERAPIST_COLUMNS = [
  'id',
  'location_id',
  'therapist_code',
  'full_name',
  'specialization',
  'status',
  'created_at',
].join(',');

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  const message = error.message || '';
  const code = error.code || '';
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    message.includes('schema cache') ||
    message.includes('does not exist')
  );
}

function isNoRowsError(error: any): boolean {
  return error?.code === 'PGRST116';
}

export async function listEmployees() {
  const supabase = createClient() as any;
  try {
    const { data, error } = await supabase
      .from('employees')
      .select(EMPLOYEE_COLUMNS)
      .order('full_name', { ascending: true });

    if (error) {
      if (isMissingTableError(error)) {
        console.warn('Supabase database missing employees table, falling back to therapists table.', error);
        return listTherapistEmployees(supabase);
      }
      throw error;
    }
    return (data || []).map(normalizeEmployee) as Employee[];
  } catch (err: any) {
    if (isMissingTableError(err)) {
      console.warn('Supabase database missing employees table (exception caught), falling back to therapists table.', err);
      return listTherapistEmployees(supabase);
    }
    throw err;
  }
}

export async function createEmployee(payload: EmployeePayload) {
  const supabase = createClient() as any;
  const prepared = prepareEmployeePayload(payload, true);
  if (!prepared.employee_code) {
    prepared.employee_code = await generateEmployeeCode(supabase, prepared.location_id as string | null, payload.position);
  }
  try {
    const { data, error } = await supabase
      .from('employees')
      .insert(prepared)
      .select(EMPLOYEE_COLUMNS)
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        console.warn('Supabase database missing employees table, creating record in therapists table.', error);
        return createTherapistEmployee(supabase, payload);
      }
      throw error;
    }
    return normalizeEmployee(data as Employee);
  } catch (err: any) {
    if (isMissingTableError(err)) {
      console.warn('Supabase database missing employees table (exception caught), creating record in therapists table.', err);
      return createTherapistEmployee(supabase, payload);
    }
    throw err;
  }
}

export async function updateEmployee(id: string, payload: EmployeePayload) {
  const supabase = createClient() as any;
  try {
    const { data, error } = await supabase
      .from('employees')
      .update({
        ...prepareEmployeePayload(payload, false),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select(EMPLOYEE_COLUMNS)
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        console.warn('Supabase database missing employees table, updating record in therapists table.', error);
        return updateTherapistEmployee(supabase, id, payload);
      }
      if (isNoRowsError(error)) {
        return updateTherapistEmployee(supabase, id, payload);
      }
      throw error;
    }

    if (!data) return updateTherapistEmployee(supabase, id, payload);
    return normalizeEmployee(data as Employee);
  } catch (err: any) {
    if (isMissingTableError(err)) {
      console.warn('Supabase database missing employees table (exception caught), updating record in therapists table.', err);
      return updateTherapistEmployee(supabase, id, payload);
    }
    throw err;
  }
}

export async function archiveEmployee(id: string) {
  const supabase = createClient() as any;
  let endDate = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('employees')
    .select('end_date')
    .eq('id', id)
    .maybeSingle();

  if (!error && data?.end_date) {
    endDate = data.end_date;
  } else if (error && !isMissingTableError(error) && !isNoRowsError(error)) {
    throw error;
  }

  return updateEmployee(id, {
    end_date: endDate,
    employee_status: 'Archived',
    status: 'inactive',
  });
}

async function listTherapistEmployees(supabase: any): Promise<Employee[]> {
  const { data, error } = await supabase
    .from('therapists')
    .select(THERAPIST_COLUMNS)
    .order('full_name', { ascending: true });

  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }

  return (data || []).map(therapistToEmployee);
}

async function createTherapistEmployee(supabase: any, payload: EmployeePayload): Promise<Employee> {
  const prepared = prepareTherapistPayload(payload, true);
  if (!prepared.therapist_code) {
    prepared.therapist_code = await generateEmployeeCode(supabase, prepared.location_id as string | null, payload.position);
  }
  const { data, error } = await supabase
    .from('therapists')
    .insert(prepared)
    .select(THERAPIST_COLUMNS)
    .single();

  if (error) throw error;
  return therapistToEmployee(data);
}

async function updateTherapistEmployee(supabase: any, id: string, payload: EmployeePayload): Promise<Employee> {
  const prepared = prepareTherapistPayload(payload, false);
  const { data, error } = await supabase
    .from('therapists')
    .update(prepared)
    .eq('id', id)
    .select(THERAPIST_COLUMNS)
    .single();

  if (error) {
    if (isMissingTableError(error) || isNoRowsError(error)) throw new NotFoundError('Employee not found.');
    throw error;
  }
  if (!data) throw new NotFoundError('Employee not found.');
  return therapistToEmployee(data);
}

function prepareEmployeePayload(payload: EmployeePayload, isCreate: boolean) {
  const next: Record<string, unknown> = {};
  const fields: Array<keyof EmployeePayload> = [
    'address',
    'email',
    'emergency_contact_name',
    'emergency_contact_phone',
    'employee_code',
    'employee_status',
    'employment_type',
    'end_date',
    'full_name',
    'location_id',
    'manager_id',
    'notes',
    'phone',
    'position',
    'start_date',
    'status',
    'user_id',
    'annual_leave_entitlement',
    'cv_url',
    'cv_name',
  ];

  for (const field of fields) {
    if (payload[field] === undefined) continue;
    const value = normalizeValue(payload[field]);
    if (!isCreate && field === 'employee_code' && value === null) continue;
    next[field] = value;
  }

  if (isCreate && !next.employee_status) {
    next.employee_status = 'Probation';
  }

  const employeeStatus = next.employee_status as EmployeeStatus | undefined;
  if (employeeStatus) {
    next.status = employeeStatusToAvailability(employeeStatus);
  } else if (isCreate && !next.status) {
    next.status = 'active';
  }

  return next;
}

async function generateEmployeeCode(supabase: any, locationId: string | null, position: string | null | undefined) {
  const prefix = normalizePositionPrefix(position);
  let query = supabase
    .from('employees')
    .select('employee_code')
    .ilike('employee_code', `${prefix}-%`);

  if (locationId) {
    query = query.eq('location_id', locationId);
  }

  const { data, error } = await query;
  if (error && !isMissingTableError(error)) throw error;

  const highest = (data || []).reduce((max: number, row: { employee_code?: string | null }) => {
    const match = String(row.employee_code || '').match(new RegExp(`^${prefix}-(\\d+)$`, 'i'));
    const value = match ? Number(match[1]) : 0;
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);

  return `${prefix}-${String(highest + 1).padStart(3, '0')}`;
}

function normalizePositionPrefix(position: string | null | undefined) {
  const normalized = String(position || '').trim().toLowerCase();
  if (normalized === 'om' || normalized.includes('operation manager') || normalized.includes('operations manager')) {
    return 'OM';
  }
  return 'EMP';
}

function normalizeEmployee(employee: Employee): Employee {
  const employeeStatus = normalizeEmployeeStatus(employee.employee_status || availabilityToEmployeeStatus(employee.status));
  return {
    ...employee,
    employee_status: employeeStatus,
    status: employee.status || employeeStatusToAvailability(employeeStatus),
    annual_leave_entitlement: Number(employee.annual_leave_entitlement ?? 14),
  };
}

function therapistToEmployee(row: any): Employee {
  const employeeStatus = availabilityToEmployeeStatus(row.status);
  return normalizeEmployee({
    id: row.id,
    location_id: row.location_id,
    employee_code: row.therapist_code || '',
    full_name: row.full_name || '',
    position: row.specialization || null,
    status: row.status || 'inactive',
    phone: null,
    email: null,
    address: null,
    employment_type: null,
    start_date: null,
    end_date: null,
    employee_status: employeeStatus,
    manager_id: null,
    emergency_contact_name: null,
    emergency_contact_phone: null,
    notes: null,
    created_at: row.created_at || null,
    updated_at: null,
    user_id: null,
    annual_leave_entitlement: 14,
    cv_url: null,
    cv_name: null,
  });
}

function prepareTherapistPayload(payload: EmployeePayload, isCreate: boolean) {
  const next: Record<string, unknown> = {};
  if (payload.location_id !== undefined) next.location_id = normalizeValue(payload.location_id);
  if (payload.employee_code !== undefined) next.therapist_code = normalizeValue(payload.employee_code);
  if (payload.full_name !== undefined) next.full_name = normalizeValue(payload.full_name);
  if (payload.position !== undefined) next.specialization = normalizeValue(payload.position);

  const employeeStatus = payload.employee_status || (isCreate ? 'Probation' : undefined);
  if (employeeStatus) next.status = employeeStatusToAvailability(employeeStatus);
  if (payload.status !== undefined) next.status = normalizeValue(payload.status);
  if (isCreate && !next.status) next.status = 'active';

  return next;
}

function normalizeValue(value: unknown) {
  if (typeof value !== 'string') return value ?? null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function employeeStatusToAvailability(status: EmployeeStatus) {
  return status === 'Active' || status === 'Probation'
    ? 'active'
    : 'inactive';
}

function availabilityToEmployeeStatus(status: string): EmployeeStatus {
  return status === 'active' ? 'Active' : 'Archived';
}

function normalizeEmployeeStatus(status: string | null | undefined): EmployeeStatus {
  if (status === 'Probation' || status === 'Active' || status === 'Archived') return status;
  if (status === 'On Leave') return 'Active';
  return 'Archived';
}
