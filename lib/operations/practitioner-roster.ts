import { OperationsBacklogFilterOption } from '../../types/clinics';
import { normalizePersonName } from './location-labels';

export type OperationsPractitionerRosterRow = {
  id: string;
  name: string;
  position: string | null;
  status?: string | null;
  employee_status?: string | null;
};

type EmployeeRow = {
  employee_status?: string | null;
  full_name: string | null;
  id: string;
  position?: string | null;
  status?: string | null;
};

type TherapistRow = {
  full_name: string | null;
  id: string;
  specialization?: string | null;
  status?: string | null;
};

export function isMissingSchemaError(error: any): boolean {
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

export async function listCenterPractitionerRoster(
  supabase: any,
  locationId: string | 'all' | null | undefined
): Promise<OperationsPractitionerRosterRow[]> {
  if (!locationId || locationId === 'all') return [];

  const employees = await listEmployeeRoster(supabase, locationId);
  if (employees.length) return employees;
  return listTherapistRoster(supabase, locationId);
}

export async function listPractitionerPositionMap(
  supabase: any,
  locationId: string | 'all' | null | undefined
) {
  const roster = await listCenterPractitionerRoster(supabase, locationId);
  return new Map(roster.map(row => [normalizePersonName(row.name), row.position]));
}

export function positionLabel(position: string | null | undefined) {
  return position?.trim() || 'Therapist';
}

export function toRosterOptions(roster: OperationsPractitionerRosterRow[]): OperationsBacklogFilterOption[] {
  return roster.map(row => ({
    label: `${row.name} · ${positionLabel(row.position)}`,
    value: row.name,
  }));
}

async function listEmployeeRoster(supabase: any, locationId: string): Promise<OperationsPractitionerRosterRow[]> {
  const { data, error } = await supabase
    .from('employees')
    .select('id,full_name,position,status,employee_status')
    .eq('location_id', locationId)
    .order('full_name', { ascending: true });

  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }

  const rows = ((data || []) as EmployeeRow[])
    .filter(row => row.full_name)
    .filter(isActiveEmployee)
    .map(row => ({
      employee_status: row.employee_status,
      id: row.id,
      name: row.full_name || '',
      position: row.position || null,
      status: row.status,
    }));

  const clinicalRows = rows.filter(isClinicalPractitioner);
  return clinicalRows.length ? clinicalRows : rows;
}

async function listTherapistRoster(supabase: any, locationId: string): Promise<OperationsPractitionerRosterRow[]> {
  const { data, error } = await supabase
    .from('therapists')
    .select('id,full_name,specialization,status')
    .eq('location_id', locationId)
    .order('full_name', { ascending: true });

  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw error;
  }

  const rows = ((data || []) as TherapistRow[])
    .filter(row => row.full_name)
    .filter(row => row.status !== 'inactive')
    .map(row => ({
      id: row.id,
      name: row.full_name || '',
      position: row.specialization || null,
      status: row.status,
    }));

  const clinicalRows = rows.filter(isClinicalPractitioner);
  return clinicalRows.length ? clinicalRows : rows;
}

function isActiveEmployee(row: EmployeeRow) {
  if (row.status === 'inactive') return false;
  if (row.employee_status === 'Archived') return false;
  return true;
}

function isClinicalPractitioner(row: { position?: string | null }) {
  const position = `${row.position || ''}`.toLowerCase();
  if (!position.trim()) return true;
  return (
    position.includes('physio') ||
    position.includes('therap') ||
    position.includes('rehab') ||
    position.includes('clinical') ||
    position.includes('practitioner')
  );
}
