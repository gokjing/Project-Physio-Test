import { AuthUser } from '../../types/auth';
import {
  CommissionReportTotals,
  OmCommissionReportRow,
  PartnerCommissionReportRow,
  ReportFilterOptions,
  ReportOperationsManagerOption,
  ReportPartnerOption,
  ReportResponse,
  ReportTherapistOption,
  TherapistAbrReportRow,
  TherapistAbrReportTotals,
} from '../../types/reports';
import { AnalyticsDateRange } from '../../types/analytics';
import { ReportQuery } from '../validations/reports';
import { createAdminClient } from '../supabase/server';
import { listVisibleLocations } from '../clinics/bookings';
import { listArrivedAppointmentRows } from '../analytics/therapist-performance';
import { numeric, round } from '../analytics/helpers';

const ABR_PER_SESSION = 5;

type LocationOption = { id: string; name: string };

type PartnerRecord = {
  id: string;
  company_name: string;
  preferred_name: string | null;
  referral_id: string | null;
  commission_rate: unknown;
  location_id: string;
};

type ClientRow = {
  patient_id: string | null;
  location_id: string | null;
  patient_code: string | null;
  acquired_month_start: string | null;
  client_source_category: string | null;
  client_source_detail: string | null;
  client_source_raw: string | null;
  first_visit_revenue: unknown;
  first_visit_sessions: unknown;
};

type PatientRow = {
  id: string;
  patient_code: string;
  first_name: string | null;
  last_name: string | null;
  source_partner_id: string | null;
};

type PersonRow = {
  id: string;
  full_name: string | null;
  location_id: string | null;
  status?: string | null;
  employee_status?: string | null;
};

type ReportScope = {
  locations: LocationOption[];
  locationIds: string[];
  requestedLocationId: string;
};

export async function getOmCommissionsReport(
  user: AuthUser,
  query: ReportQuery
): Promise<ReportResponse<OmCommissionReportRow, CommissionReportTotals>> {
  const supabase = createAdminClient() as any;
  const scope = await resolveScope(user, query.location_id);
  const partners = await listPartnerRecords(supabase, scope.locationIds);
  const operationsManagers = await listOperationsManagerOptions(supabase, scope.locationIds);
  const partnerById = new Map(partners.map(partner => [partner.id, partner]));
  const monthRange = toMonthRange(query);
  const grouped = new Map<string, OmCommissionReportRow>();

  if (partners.length) {
    let referralQuery = supabase
      .from('mv_partner_referrals' as any)
      .select('partner_id,first_visit_revenue_total,first_visit_sessions_total,month')
      .in('partner_id', partners.map(partner => partner.id))
      .gte('month', monthRange.from)
      .lte('month', monthRange.to);

    referralQuery = applyLocationFilter(referralQuery, scope.locationIds);
    const { data, error } = await referralQuery;
    if (error) throw error;

    for (const referral of (data || []) as any[]) {
      const partner = partnerById.get(referral.partner_id);
      if (!partner) continue;

      const current = grouped.get(partner.id) || {
        partner_id: partner.id,
        partner_name: partnerName(partner),
        referral_id: partner.referral_id || null,
        total_first_visit_revenue: 0,
        total_first_visit_sessions: 0,
        commissions: 0,
      };
      current.total_first_visit_revenue += numeric(referral.first_visit_revenue_total);
      current.total_first_visit_sessions += numeric(referral.first_visit_sessions_total);
      grouped.set(partner.id, current);
    }
  }

  const rows = [...grouped.values()]
    .map(row => {
      const partner = partnerById.get(row.partner_id);
      const commissionRate = numeric(partner?.commission_rate);
      return {
        ...row,
        total_first_visit_revenue: round(row.total_first_visit_revenue),
        total_first_visit_sessions: round(row.total_first_visit_sessions),
        commissions: round(row.total_first_visit_revenue * (commissionRate / 100)),
      };
    })
    .filter(row => row.total_first_visit_revenue > 0 || row.total_first_visit_sessions > 0)
    .sort((a, b) => a.partner_name.localeCompare(b.partner_name));

  return {
    generated_at: new Date().toISOString(),
    rows,
    totals: commissionTotals(rows),
    filter_options: filterOptions(scope.locations, [], [], operationsManagers),
  };
}

export async function getPartnerCommissionsReport(
  user: AuthUser,
  query: ReportQuery
): Promise<ReportResponse<PartnerCommissionReportRow, CommissionReportTotals>> {
  const supabase = createAdminClient() as any;
  const scope = await resolveScope(user, query.location_id);
  const partners = await listPartnerRecords(supabase, scope.locationIds);
  const filteredPartners = filterPartners(partners, query.partner_id);
  const partnerById = new Map(filteredPartners.map(partner => [partner.id, partner]));
  const partnerByReferral = new Map<string, PartnerRecord>();
  for (const partner of filteredPartners) {
    const normalized = normalizeReferral(partner.referral_id);
    if (normalized) partnerByReferral.set(`${partner.location_id}:${normalized}`, partner);
  }

  const monthRange = toMonthRange(query);
  let clientQuery = supabase
    .from('mv_clients' as any)
    .select('patient_id,location_id,patient_code,acquired_month_start,client_source_category,client_source_detail,client_source_raw,first_visit_revenue,first_visit_sessions')
    .eq('client_source_category', 'Referral')
    .gte('acquired_month_start', monthRange.from)
    .lte('acquired_month_start', monthRange.to);

  clientQuery = applyLocationFilter(clientQuery, scope.locationIds);
  const { data: clientData, error: clientError } = await clientQuery;
  if (clientError) throw clientError;

  const clients = ((clientData || []) as ClientRow[]).filter(row => row.patient_id && row.location_id);
  const patientMap = await listPatients(supabase, clients.map(row => row.patient_id).filter(Boolean) as string[]);
  const rows: PartnerCommissionReportRow[] = [];

  for (const client of clients) {
    const patient = patientMap.get(client.patient_id as string);
    const sourcePartner = patient?.source_partner_id ? partnerById.get(patient.source_partner_id) : null;
    const referralKey = normalizeReferral(client.client_source_detail) || normalizeReferral(client.client_source_raw);
    const referralPartner = referralKey ? partnerByReferral.get(`${client.location_id}:${referralKey}`) : null;
    const partner = referralPartner || sourcePartner;
    if (!partner) continue;
    if (query.partner_id && partner.id !== query.partner_id) continue;

    const firstVisitRevenue = numeric(client.first_visit_revenue);
    const firstVisitSessions = numeric(client.first_visit_sessions);
    const commissionRate = numeric(partner.commission_rate);
    rows.push({
      patient_id: client.patient_id as string,
      client_name: patientName(patient, client.patient_code),
      client_id: patient?.patient_code || client.patient_code || '-',
      partner_id: partner.id,
      first_visit_revenue: round(firstVisitRevenue),
      first_visit_sessions: round(firstVisitSessions),
      commissions: round(firstVisitRevenue * (commissionRate / 100)),
    });
  }

  rows.sort((a, b) => a.client_name.localeCompare(b.client_name) || a.client_id.localeCompare(b.client_id));

  return {
    generated_at: new Date().toISOString(),
    rows,
    totals: commissionTotals(rows.map(row => ({
      total_first_visit_revenue: row.first_visit_revenue,
      total_first_visit_sessions: row.first_visit_sessions,
      commissions: row.commissions,
    }))),
    filter_options: filterOptions(scope.locations, partners),
  };
}

export async function getTherapistsAbrReport(
  user: AuthUser,
  query: ReportQuery
): Promise<ReportResponse<TherapistAbrReportRow, TherapistAbrReportTotals>> {
  const supabase = createAdminClient() as any;
  const scope = await resolveScope(user, query.location_id);
  const therapists = await listTherapistOptions(supabase, scope.locationIds);

  if (!query.therapist_id || !scope.locationIds.length) {
    return {
      generated_at: new Date().toISOString(),
      rows: [],
      totals: { sessions: 0, total_abr: 0 },
      filter_options: filterOptions(scope.locations, [], therapists),
    };
  }

  const locationScope = scope.locationIds.length === 1 ? scope.locationIds[0] : 'all';
  const appointments = await listArrivedAppointmentRows(
    supabase,
    locationScope,
    { from: query.from, to: query.to } as AnalyticsDateRange
  );
  const scopedAppointments = appointments.filter(row => row.employee_id === query.therapist_id);
  const patientMap = await listPatients(supabase, scopedAppointments.map(row => row.patient_id));

  const rows = scopedAppointments
    .map(row => {
      const patient = patientMap.get(row.patient_id);
      return {
        appointment_id: row.id,
        patient_id: row.patient_id,
        client: patientName(patient, patient?.patient_code),
        appointment_date: row.scheduled_at,
        abr: ABR_PER_SESSION,
      };
    })
    .sort((a, b) => a.appointment_date.localeCompare(b.appointment_date) || a.client.localeCompare(b.client));

  return {
    generated_at: new Date().toISOString(),
    rows,
    totals: {
      sessions: rows.length,
      total_abr: round(rows.reduce((sum, row) => sum + row.abr, 0)),
    },
    filter_options: filterOptions(scope.locations, [], therapists),
  };
}

async function resolveScope(user: AuthUser, locationId?: string): Promise<ReportScope> {
  const visibleLocations = await listVisibleLocations(user);
  const requestedLocationId = locationId || (user.role === 'super_admin' ? 'all' : user.location_id);
  const locations = requestedLocationId && requestedLocationId !== 'all'
    ? visibleLocations.filter(location => location.id === requestedLocationId)
    : visibleLocations;

  return {
    locations,
    locationIds: locations.map(location => location.id),
    requestedLocationId,
  };
}

function applyLocationFilter(query: any, locationIds: string[]) {
  if (locationIds.length === 0) return query.eq('location_id', '00000000-0000-0000-0000-000000000000');
  if (locationIds.length === 1) return query.eq('location_id', locationIds[0]);
  return query.in('location_id', locationIds);
}

async function listPartnerRecords(supabase: any, locationIds: string[]): Promise<PartnerRecord[]> {
  if (!locationIds.length) return [];

  let query = supabase
    .from('partners')
    .select('id,company_name,preferred_name,referral_id,commission_rate,location_id,status')
    .neq('status', 'archived')
    .order('company_name', { ascending: true });

  query = applyLocationFilter(query, locationIds);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as PartnerRecord[];
}

function filterPartners(partners: PartnerRecord[], partnerId?: string) {
  if (!partnerId) return partners;
  return partners.filter(partner => partner.id === partnerId);
}

async function listPatients(supabase: any, patientIds: string[]) {
  const uniqueIds = [...new Set(patientIds.filter(Boolean))];
  const map = new Map<string, PatientRow>();
  if (!uniqueIds.length) return map;

  const { data, error } = await supabase
    .from('patients')
    .select('id,patient_code,first_name,last_name,source_partner_id')
    .in('id', uniqueIds);
  if (error) throw error;

  for (const row of (data || []) as PatientRow[]) {
    map.set(row.id, row);
  }
  return map;
}

async function listTherapistOptions(supabase: any, locationIds: string[]): Promise<ReportTherapistOption[]> {
  if (!locationIds.length) return [];
  const employees = await listPeopleOptions(supabase, 'employees', 'id,full_name,location_id,status,employee_status', locationIds);
  const therapists = await listPeopleOptions(supabase, 'therapists', 'id,full_name,location_id,status', locationIds);
  const seen = new Set<string>();
  return [...employees, ...therapists]
    .filter(person => {
      if (!person.id || seen.has(person.id)) return false;
      seen.add(person.id);
      if (person.employee_status === 'Archived') return false;
      return person.status !== 'inactive';
    })
    .map(person => ({ label: person.full_name || 'Unknown practitioner', value: person.id }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

async function listOperationsManagerOptions(supabase: any, locationIds: string[]): Promise<ReportOperationsManagerOption[]> {
  if (!locationIds.length) return [];
  let query = supabase
    .from('employees')
    .select('id,full_name,location_id,position,status,employee_status')
    .ilike('position', 'Operations Manager')
    .order('full_name', { ascending: true });

  query = applyLocationFilter(query, locationIds);
  const { data, error } = await query;
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }

  return ((data || []) as Array<PersonRow & { position?: string | null }>)
    .filter(person => {
      if (!person.id) return false;
      if (person.employee_status === 'Archived') return false;
      return person.status !== 'inactive';
    })
    .map(person => ({ label: person.full_name || 'Unnamed Operations Manager', value: person.id }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

async function listPeopleOptions(supabase: any, table: string, columns: string, locationIds: string[]): Promise<PersonRow[]> {
  let query = supabase
    .from(table)
    .select(columns)
    .order('full_name', { ascending: true });
  query = applyLocationFilter(query, locationIds);

  const { data, error } = await query;
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return (data || []) as PersonRow[];
}

function filterOptions(
  locations: LocationOption[],
  partners: PartnerRecord[] = [],
  therapists: ReportTherapistOption[] = [],
  operationsManagers: ReportOperationsManagerOption[] = []
): ReportFilterOptions {
  const options: ReportFilterOptions = {
    locations: locations.map(location => ({ label: location.name, value: location.id })),
  };

  if (partners.length) {
    options.partners = partners.map(partner => ({
      label: partnerName(partner),
      value: partner.id,
      referral_id: partner.referral_id || null,
    })) as ReportPartnerOption[];
  }

  if (therapists.length) {
    options.therapists = therapists;
  }

  if (operationsManagers.length) {
    options.operations_managers = operationsManagers;
  }

  return options;
}

function toMonthRange(query: ReportQuery) {
  return {
    from: `${query.from.slice(0, 7)}-01`,
    to: `${query.to.slice(0, 7)}-01`,
  };
}

function commissionTotals(rows: Array<{ total_first_visit_revenue: number; total_first_visit_sessions: number; commissions: number }>): CommissionReportTotals {
  return {
    total_first_visit_revenue: round(rows.reduce((sum, row) => sum + row.total_first_visit_revenue, 0)),
    total_first_visit_sessions: round(rows.reduce((sum, row) => sum + row.total_first_visit_sessions, 0)),
    total_commissions: round(rows.reduce((sum, row) => sum + row.commissions, 0)),
  };
}

function partnerName(partner: PartnerRecord) {
  return partner.preferred_name || partner.company_name || 'Unnamed partner';
}

function patientName(patient: PatientRow | undefined, fallback?: string | null) {
  if (!patient) return fallback || '-';
  const fullName = [patient.first_name, patient.last_name].filter(Boolean).join(' ').trim();
  return fullName || patient.patient_code || fallback || '-';
}

function normalizeReferral(value: string | null | undefined) {
  const normalized = String(value || '').trim();
  if (!normalized) return '';
  return normalized.replace(/[ \t]*-[ \t]*/g, '-').toUpperCase();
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
