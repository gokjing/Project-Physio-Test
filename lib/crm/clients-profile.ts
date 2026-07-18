import { AuthUser } from '../../types/auth';
import {
  ClientAcquisitionTrendPoint,
  ClientProfileDetail,
  ClientProfileDistribution,
  ClientProfilePackageMix,
  ClientProfileProductType,
  ClientProfileRecentAppointment,
  ClientProfileRecentInvoiceItem,
  ClientProfileReport,
  ClientProfileRow,
  ClientProfileServiceLengthDistribution,
  ClientProfileStatus,
} from '../../types/crm';
import { numeric, round, safeDivide, toIsoDate } from '../analytics/helpers';
import { ValidationError } from '../api/errors';
import { listVisibleLocations } from '../clinics/bookings';
import { createAdminClient } from '../supabase/server';

const PAGE_SIZE = 1000;
const ACTIVE_WINDOW_DAYS = 15;
const AT_RISK_WINDOW_DAYS = 30;
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CLIENT_AGE_GROUPS = ['0-29', '30-59', '60-74', '75+', 'Unknown'];

export type ClientProfileQuery = {
  active_window_days?: number;
  age_group?: string;
  location_id?: string | 'all';
  package_type?: string;
  patient_id?: string;
  product_type?: ClientProfileProductType;
  search?: string;
  service_category?: string;
  status?: ClientProfileStatus | 'all';
};

type LocationOption = { id: string; name: string };

type PatientRow = {
  id: string;
  location_id: string;
  patient_code: string;
  phone_number: string | null;
  first_name: string | null;
  last_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  patient_acquired_at: string | null;
};

type AppointmentRow = {
  id: string;
  location_id: string;
  patient_id: string;
  scheduled_at: string;
  status: string | null;
};

type InvoiceItemRow = {
  invoice_id: string | null;
  invoice_number: string;
  invoice_date: string | null;
  patient_id: string | null;
  item_type: string | null;
  item_name: string;
  payments_applied: unknown;
  invoice_revenue: unknown;
  analytics_category?: string | null;
  service_type?: string | null;
  package_type?: string | null;
  service_category?: string | null;
  sessions_sold: unknown;
  age_group: string | null;
};

type ClientAcquisitionSourceRow = {
  patient_id: string | null;
  location_id: string | null;
  year_acquired: number | string | null;
  month_acquired: number | string | null;
};

type ClientSummaryRow = {
  patient_id: string | null;
  location_id: string | null;
  age_group: string | null;
};

type MappingRow = {
  analytics_category: string | null;
  item_name: string;
  item_type: string | null;
  package_type: string | null;
  service_category: string | null;
};

type PatientFacts = {
  row: ClientProfileRow;
  appointments: AppointmentRow[];
  invoiceItems: InvoiceItemRow[];
  packageMix: ClientProfilePackageMix[];
  packageLabels: Set<string>;
};

export async function getClientProfileReport(user: AuthUser, query: ClientProfileQuery): Promise<ClientProfileReport> {
  const visibleLocations = await listVisibleLocations(user);
  const locations = resolveLocations(visibleLocations, query.location_id);
  const locationIds = locations.map(location => location.id);
  const activeWindowDays = ACTIVE_WINDOW_DAYS;
  const asOf = toIsoDate(new Date());

  if (!locationIds.length) {
    return emptyReport(activeWindowDays, asOf, visibleLocations);
  }

  const supabase = createAdminClient() as any;
  const [patients, appointmentRows, invoiceRows, clientSummaryRows, newCustomersByMonth] = await Promise.all([
    listPatients(supabase, locationIds),
    listArrivedAppointments(supabase, locationIds),
    listInvoiceItems(supabase, locationIds),
    listClientSummaryRows(supabase, locationIds),
    listNewCustomersByMonth(supabase, locationIds),
  ]);
  const metricInvoiceRows = filterInvoiceItemsForMetrics(invoiceRows, query);

  const locationById = new Map(locations.map(location => [location.id, location.name]));
  const appointmentsByPatient = groupBy(appointmentRows, row => row.patient_id);
  const clientSummaryByPatient = new Map(clientSummaryRows
    .filter(row => row.patient_id)
    .map(row => [row.patient_id as string, row]));
  const itemsByPatient = groupBy(
    metricInvoiceRows.filter((row): row is InvoiceItemRow & { patient_id: string } => Boolean(row.patient_id)),
    row => row.patient_id
  );

  const facts = patients.map(patient => buildPatientFacts(
    patient,
    locationById.get(patient.location_id) || 'Unknown location',
    appointmentsByPatient.get(patient.id) || [],
    itemsByPatient.get(patient.id) || [],
    normalizeMvAgeGroup(clientSummaryByPatient.get(patient.id)?.age_group),
    activeWindowDays,
    asOf
  ));

  const p75Spend = percentile(facts.map(fact => fact.row.lifetime_spending), 0.75);
  const averageLifetimeSpend = safeDivide(
    facts.reduce((sum, fact) => sum + fact.row.lifetime_spending, 0),
    facts.length
  );

  const allFacts = facts.map(fact => ({
    ...fact,
    row: {
      ...fact.row,
      insight_badges: insightBadges(fact.row, p75Spend, averageLifetimeSpend),
    },
  }));

  const filteredFacts = filterFacts(allFacts, query);
  const rows = filteredFacts.map(fact => fact.row).sort(sortClientRows);
  const selectedFact = selectFact(filteredFacts, query.patient_id);

  return {
    active_window_days: activeWindowDays,
    as_of: asOf,
    summary: summarize(rows),
    clients: rows,
    top_spending_clients: [...rows].sort((a, b) => b.lifetime_spending - a.lifetime_spending).slice(0, 10),
    high_value_at_risk_clients: rows
      .filter(row => row.status === 'at_risk')
      .sort((a, b) => b.lifetime_spending - a.lifetime_spending)
      .slice(0, 10),
    spending_by_age_group: spendingByGroup(filteredFacts, fact => fact.row.age_group),
    spending_by_package: spendingByPackage(filteredFacts),
    spending_by_product_type: spendingByProductType(filteredFacts),
    spending_by_service_category: spendingByServiceCategory(filteredFacts),
    new_customers_by_month: newCustomersByMonth,
    service_length_distribution: serviceLengthDistribution(rows),
    selected_client: selectedFact ? toClientDetail(selectedFact) : null,
    filter_options: {
      locations: visibleLocations.map(location => ({ id: location.id, name: location.name })),
      age_groups: orderedAgeGroups(allFacts.map(fact => fact.row.age_group)),
      packages: uniqueSorted(allFacts.flatMap(fact => [...fact.packageLabels])),
      product_types: ['overall', 'service', 'product'],
      service_categories: uniqueSorted(invoiceRows.map(item => serviceCategoryForItem(item)).filter(Boolean) as string[]),
    },
  };
}

export function localPreviewClientProfileReport(query: ClientProfileQuery = {}): ClientProfileReport {
  const activeWindowDays = ACTIVE_WINDOW_DAYS;
  const asOf = '2026-06-09';
  const location = { id: 'd3b07384-d113-4956-a5d6-ec24d36ef5c3', name: 'Prime Motion Ipoh' };
  const rows: ClientProfileRow[] = [
    {
      patient_id: 'preview-client-1',
      patient_code: 'PM-1027',
      phone_number: '+60 12-555 1027',
      full_name: 'Alicia Tan',
      location_id: location.id,
      location_name: location.name,
      gender: 'Female',
      age_group: '30-59',
      patient_acquired_at: '2025-08-14',
      first_visit: '2025-08-14',
      latest_visit: '2026-05-28',
      days_since_latest_visit: 12,
      service_days: 287,
      arrived_visits: 18,
      lifetime_spending: 4380,
      average_spend_per_arrived_visit: 243,
      top_package: '12ss package',
      status: 'active',
      insight_badges: ['Long-term active', 'Top spender'],
    },
    {
      patient_id: 'preview-client-2',
      patient_code: 'PM-0974',
      phone_number: '+60 12-555 0974',
      full_name: 'Daniel Lim',
      location_id: location.id,
      location_name: location.name,
      gender: 'Male',
      age_group: '30-59',
      patient_acquired_at: '2025-03-03',
      first_visit: '2025-03-03',
      latest_visit: '2026-05-18',
      days_since_latest_visit: 22,
      service_days: 441,
      arrived_visits: 21,
      lifetime_spending: 6010,
      average_spend_per_arrived_visit: 286,
      top_package: '6ss package',
      status: 'at_risk',
      insight_badges: ['High-value at risk', 'Long-term client', 'Top spender'],
    },
    {
      patient_id: 'preview-client-3',
      patient_code: 'PM-0842',
      phone_number: null,
      full_name: 'Ong Wei Ming',
      location_id: location.id,
      location_name: location.name,
      gender: 'Male',
      age_group: '30-59',
      patient_acquired_at: '2024-12-09',
      first_visit: '2024-12-09',
      latest_visit: '2026-02-03',
      days_since_latest_visit: 126,
      service_days: 430,
      arrived_visits: 13,
      lifetime_spending: 3005,
      average_spend_per_arrived_visit: 231,
      top_package: '3ss package',
      status: 'inactive',
      insight_badges: ['Long-term client'],
    },
    {
      patient_id: 'preview-client-4',
      patient_code: 'PM-1201',
      phone_number: '+60 12-555 1201',
      full_name: 'Siti Rahman',
      location_id: location.id,
      location_name: location.name,
      gender: 'Female',
      age_group: '0-29',
      patient_acquired_at: '2026-01-18',
      first_visit: '2026-01-18',
      latest_visit: '2026-01-18',
      days_since_latest_visit: 142,
      service_days: 0,
      arrived_visits: 1,
      lifetime_spending: 220,
      average_spend_per_arrived_visit: 220,
      top_package: 'Single session',
      status: 'inactive',
      insight_badges: ['One-visit client'],
    },
  ];

  const facts = rows.map(row => {
    const packageMix = [{
      label: row.top_package || 'Unassigned',
      revenue: row.lifetime_spending,
      sessions_sold: row.arrived_visits,
      items: Math.max(1, row.arrived_visits),
    }];
    return {
      row,
      appointments: row.latest_visit ? [{ id: `${row.patient_id}-appt`, location_id: row.location_id, patient_id: row.patient_id, scheduled_at: row.latest_visit, status: 'completed' }] : [],
      invoiceItems: [],
      packageMix,
      packageLabels: new Set(packageMix.map(item => item.label)),
    };
  });

  const filtered = filterFacts(facts, query);
  const filteredRows = filtered.map(fact => fact.row);
  const selectedFact = selectFact(filtered, query.patient_id);

  return {
    active_window_days: activeWindowDays,
    as_of: asOf,
    summary: summarize(filteredRows),
    clients: filteredRows,
    top_spending_clients: [...filteredRows].sort((a, b) => b.lifetime_spending - a.lifetime_spending).slice(0, 10),
    high_value_at_risk_clients: filteredRows.filter(row => row.status === 'at_risk').sort((a, b) => b.lifetime_spending - a.lifetime_spending),
    spending_by_age_group: spendingByGroup(filtered, fact => fact.row.age_group),
    spending_by_package: spendingByPackage(filtered),
    spending_by_product_type: spendingByProductType(filtered),
    spending_by_service_category: spendingByServiceCategory(filtered),
    new_customers_by_month: [
      { year: 2024, month: 9, month_label: 'Sep', new_customers: 8 },
      { year: 2024, month: 10, month_label: 'Oct', new_customers: 11 },
      { year: 2024, month: 11, month_label: 'Nov', new_customers: 10 },
      { year: 2024, month: 12, month_label: 'Dec', new_customers: 14 },
      { year: 2025, month: 1, month_label: 'Jan', new_customers: 12 },
      { year: 2025, month: 2, month_label: 'Feb', new_customers: 16 },
      { year: 2025, month: 3, month_label: 'Mar', new_customers: 18 },
      { year: 2025, month: 4, month_label: 'Apr', new_customers: 15 },
      { year: 2025, month: 5, month_label: 'May', new_customers: 21 },
      { year: 2025, month: 6, month_label: 'Jun', new_customers: 19 },
      { year: 2026, month: 1, month_label: 'Jan', new_customers: 17 },
      { year: 2026, month: 2, month_label: 'Feb', new_customers: 20 },
      { year: 2026, month: 3, month_label: 'Mar', new_customers: 24 },
      { year: 2026, month: 4, month_label: 'Apr', new_customers: 18 },
      { year: 2026, month: 5, month_label: 'May', new_customers: 23 },
      { year: 2026, month: 6, month_label: 'Jun', new_customers: 9 },
    ],
    service_length_distribution: serviceLengthDistribution(filteredRows),
    selected_client: selectedFact ? toClientDetail(selectedFact) : null,
    filter_options: {
      locations: [location],
      age_groups: orderedAgeGroups(rows.map(row => row.age_group)),
      packages: uniqueSorted(rows.map(row => row.top_package).filter((value): value is string => Boolean(value))),
      product_types: ['overall', 'service', 'product'],
      service_categories: ['Physiotherapy', 'Consultation'],
    },
  };
}

async function listPatients(supabase: any, locationIds: string[]): Promise<PatientRow[]> {
  try {
    return await fetchAllRows<PatientRow>((from, to) => supabase
      .from('patients')
      .select('id,location_id,patient_code,phone_number,first_name,last_name,date_of_birth,gender,patient_acquired_at')
      .in('location_id', locationIds)
      .order('last_name', { ascending: true })
      .range(from, to));
  } catch (error) {
    if (!isMissingSchemaError(error)) {
      throw error;
    }

    const rows = await fetchAllRows<Omit<PatientRow, 'phone_number'>>((from, to) => supabase
      .from('patients')
      .select('id,location_id,patient_code,first_name,last_name,date_of_birth,gender,patient_acquired_at')
      .in('location_id', locationIds)
      .order('last_name', { ascending: true })
      .range(from, to));
    return rows.map(row => ({ ...row, phone_number: null }));
  }
}

async function listArrivedAppointments(supabase: any, locationIds: string[]): Promise<AppointmentRow[]> {
  const attempts = [
    { includeArchivedColumns: true },
    { includeArchivedColumns: false },
  ];
  let lastError: any = null;

  for (const attempt of attempts) {
    try {
      return await fetchAllRows<AppointmentRow>((from, to) => {
        let request = supabase
          .from('appointments')
          .select(`id,location_id,patient_id,scheduled_at,status,patient_arrived${attempt.includeArchivedColumns ? ',archived,archived_at' : ''}`)
          .in('location_id', locationIds)
          .eq('patient_arrived', true)
          .order('scheduled_at', { ascending: false });

        if (attempt.includeArchivedColumns) {
          request = request.or('archived.is.null,archived.eq.false').is('archived_at', null);
        }

        return request.range(from, to);
      });
    } catch (error) {
      lastError = error;
      if (!isMissingSchemaError(error)) {
        throw error;
      }
    }
  }

  throw lastError;
}

async function listInvoiceItems(supabase: any, locationIds: string[]): Promise<InvoiceItemRow[]> {
  const withPackage = await fetchInvoiceItemsFromView(
    supabase,
    locationIds,
    'invoice_id,invoice_number,invoice_date,patient_id,item_type,item_name,payments_applied,invoice_revenue,analytics_category,service_category,package_type,sessions_sold,age_group'
  );

  if (withPackage.ok) {
    return hydratePackageTypes(supabase, withPackage.rows);
  }

  if (!isMissingSchemaError(withPackage.error) && !String((withPackage.error as any)?.message || '').includes('package_type')) {
    throw withPackage.error;
  }

  const compat = await fetchInvoiceItemsFromView(
    supabase,
    locationIds,
    'invoice_id,invoice_number,invoice_date,patient_id,item_type,item_name,payments_applied,invoice_revenue,analytics_category,service_category,sessions_sold,age_group'
  );

  if (!compat.ok) {
    throw compat.error;
  }

  return hydratePackageTypes(supabase, compat.rows);
}

async function fetchInvoiceItemsFromView(supabase: any, locationIds: string[], selectColumns: string) {
  try {
    const rows = await fetchAllRows<InvoiceItemRow>((from, to) => supabase
      .from('mv_invoice_item_analytics')
      .select(selectColumns)
      .in('location_id', locationIds)
      .order('invoice_date', { ascending: false })
      .range(from, to));
    return { ok: true as const, rows };
  } catch (error) {
    return { ok: false as const, error };
  }
}

async function listClientSummaryRows(supabase: any, locationIds: string[]): Promise<ClientSummaryRow[]> {
  try {
    return await fetchAllRows<ClientSummaryRow>((from, to) => supabase
      .from('mv_clients')
      .select('patient_id,location_id,age_group')
      .in('location_id', locationIds)
      .range(from, to));
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return [];
    }
    throw error;
  }
}

async function listNewCustomersByMonth(supabase: any, locationIds: string[]): Promise<ClientAcquisitionTrendPoint[]> {
  try {
    const rows = await fetchAllRows<ClientAcquisitionSourceRow>((from, to) => supabase
      .from('mv_clients')
      .select('patient_id,location_id,year_acquired,month_acquired')
      .in('location_id', locationIds)
      .order('year_acquired', { ascending: true })
      .order('month_acquired', { ascending: true })
      .range(from, to));

    return buildAcquisitionTrend(rows);
  } catch (error) {
    if (!isMissingSchemaError(error)) {
      throw error;
    }

    const rows = await fetchAllRows<ClientAcquisitionSourceRow>((from, to) => supabase
      .from('mv_invoice_item_analytics')
      .select('patient_id,location_id,year_acquired,month_acquired')
      .in('location_id', locationIds)
      .order('year_acquired', { ascending: true })
      .order('month_acquired', { ascending: true })
      .range(from, to));

    return buildAcquisitionTrend(rows);
  }
}

async function hydratePackageTypes(supabase: any, rows: InvoiceItemRow[]) {
  const { data, error } = await supabase
    .from('invoice_item_category_mapping')
    .select('item_name,item_type,analytics_category,service_category,package_type');

  if (error) {
    return rows.map(row => hydrateItemFallback(row));
  }

  const byNameAndType = new Map<string, Partial<InvoiceItemRow>>();
  const byName = new Map<string, Partial<InvoiceItemRow>>();

  for (const mapping of (data || []) as MappingRow[]) {
    const nameKey = normalizeKey(mapping.item_name);
    const values = {
      analytics_category: mapping.analytics_category,
      service_category: mapping.service_category,
      package_type: mapping.package_type,
    };
    byName.set(nameKey, values);
    if (mapping.item_type) {
      byNameAndType.set(`${nameKey}::${normalizeKey(mapping.item_type)}`, values);
    }
  }

  return rows.map(row => {
    const mappedValues = byNameAndType.get(`${normalizeKey(row.item_name)}::${normalizeKey(row.item_type)}`)
      || byName.get(normalizeKey(row.item_name));

    return hydrateItemFallback({
      ...row,
      analytics_category: row.analytics_category || mappedValues?.analytics_category || null,
      service_category: row.service_category || mappedValues?.service_category || null,
      package_type: row.package_type || mappedValues?.package_type || null,
    });
  });
}

function buildAcquisitionTrend(rows: ClientAcquisitionSourceRow[]): ClientAcquisitionTrendPoint[] {
  const earliestByClient = new Map<string, { year: number; month: number }>();

  for (const row of rows) {
    if (!row.patient_id || !row.location_id) continue;

    const year = Number(row.year_acquired);
    const month = Number(row.month_acquired);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) continue;

    const key = `${row.location_id}:${row.patient_id}`;
    const current = earliestByClient.get(key);
    if (!current || year < current.year || (year === current.year && month < current.month)) {
      earliestByClient.set(key, { year, month });
    }
  }

  const grouped = new Map<string, ClientAcquisitionTrendPoint>();
  for (const value of earliestByClient.values()) {
    const key = `${value.year}-${value.month}`;
    const current = grouped.get(key) || {
      year: value.year,
      month: value.month,
      month_label: MONTH_LABELS[value.month - 1],
      new_customers: 0,
    };
    current.new_customers += 1;
    grouped.set(key, current);
  }

  return [...grouped.values()].sort((a, b) => a.year - b.year || a.month - b.month);
}

async function fetchAllRows<T>(buildRequest: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: any }>): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await buildRequest(from, from + PAGE_SIZE - 1);
    if (error) throw error;

    const page = (data || []) as T[];
    rows.push(...page);

    if (page.length < PAGE_SIZE) {
      return rows;
    }

    from += PAGE_SIZE;
  }
}

function buildPatientFacts(
  patient: PatientRow,
  locationName: string,
  appointments: AppointmentRow[],
  invoiceItems: InvoiceItemRow[],
  mvAgeGroup: string | null,
  activeWindowDays: number,
  asOf: string
): PatientFacts {
  const sortedAppointments = [...appointments].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const firstVisit = sortedAppointments[0]?.scheduled_at?.slice(0, 10) || null;
  const latestVisit = sortedAppointments[sortedAppointments.length - 1]?.scheduled_at?.slice(0, 10) || null;
  const daysSinceLatestVisit = latestVisit ? daysBetween(latestVisit, asOf) : null;
  const serviceDays = firstVisit && latestVisit ? Math.max(0, daysBetween(firstVisit, latestVisit)) : 0;
  const packageMix = packageMixFromItems(invoiceItems);
  const lifetimeSpending = round(invoiceItems.reduce((sum, item) => sum + itemRevenue(item), 0));
  const topPackage = packageMix[0]?.label || null;
  const ageGroup = mvAgeGroup || ageGroupForPatient(patient, invoiceItems);
  const arrivedVisits = sortedAppointments.length;

  return {
    row: {
      patient_id: patient.id,
      patient_code: patient.patient_code,
      phone_number: patient.phone_number,
      full_name: fullName(patient),
      location_id: patient.location_id,
      location_name: locationName,
      gender: patient.gender,
      age_group: ageGroup,
      patient_acquired_at: patient.patient_acquired_at,
      first_visit: firstVisit,
      latest_visit: latestVisit,
      days_since_latest_visit: daysSinceLatestVisit,
      service_days: serviceDays,
      arrived_visits: arrivedVisits,
      lifetime_spending: lifetimeSpending,
      average_spend_per_arrived_visit: round(safeDivide(lifetimeSpending, arrivedVisits)),
      top_package: topPackage,
      status: statusForLatestVisit(daysSinceLatestVisit, activeWindowDays),
      insight_badges: [],
    },
    appointments: sortedAppointments,
    invoiceItems,
    packageMix,
    packageLabels: new Set(packageMix.map(item => item.label)),
  };
}

function filterFacts(facts: PatientFacts[], query: ClientProfileQuery) {
  const search = (query.search || '').trim().toLowerCase();
  const status = query.status || 'all';
  const ageGroup = normalizeFilterValue(query.age_group);
  const packageType = normalizeFilterValue(query.package_type);
  const productType = query.product_type || 'overall';
  const serviceCategory = normalizeFilterValue(query.service_category);

  return facts.filter(fact => {
    const row = fact.row;
    const matchesStatus = status === 'all' || row.status === status;
    const matchesAgeGroup = !ageGroup || row.age_group === ageGroup;
    const matchesPackage = !packageType || fact.packageLabels.has(packageType);
    const matchesProductType = productType === 'overall' || fact.invoiceItems.some(item => productTypeForItem(item) === productType);
    const matchesServiceCategory = !serviceCategory || fact.invoiceItems.some(item => productTypeForItem(item) === 'service' && serviceCategoryForItem(item) === serviceCategory);
    const matchesSearch = !search
      || row.full_name.toLowerCase().includes(search)
      || row.patient_code.toLowerCase().includes(search);

    return matchesStatus && matchesAgeGroup && matchesPackage && matchesProductType && matchesServiceCategory && matchesSearch;
  });
}

function filterInvoiceItemsForMetrics(rows: InvoiceItemRow[], query: ClientProfileQuery) {
  const productType = query.product_type || 'overall';
  const serviceCategory = normalizeFilterValue(query.service_category);

  return rows.filter(row => {
    const rowProductType = productTypeForItem(row);
    if (productType !== 'overall' && rowProductType !== productType) return false;
    if (serviceCategory && rowProductType === 'service' && serviceCategoryForItem(row) !== serviceCategory) return false;
    if (serviceCategory && rowProductType !== 'service') return false;
    return true;
  });
}

function summarize(rows: ClientProfileRow[]) {
  const lifetimeSpending = rows.reduce((sum, row) => sum + row.lifetime_spending, 0);
  const serviceRows = rows.filter(row => row.arrived_visits > 0);

  return {
    total_clients: rows.length,
    active_clients: rows.filter(row => row.status === 'active').length,
    at_risk_clients: rows.filter(row => row.status === 'at_risk').length,
    inactive_clients: rows.filter(row => row.status === 'inactive').length,
    lifetime_spending: round(lifetimeSpending),
    average_lifetime_spend_per_client: round(safeDivide(lifetimeSpending, rows.length)),
    average_service_days: round(safeDivide(
      serviceRows.reduce((sum, row) => sum + row.service_days, 0),
      serviceRows.length
    )),
  };
}

function toClientDetail(fact: PatientFacts): ClientProfileDetail {
  return {
    ...fact.row,
    package_mix: fact.packageMix,
    recent_appointments: [...fact.appointments]
      .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at))
      .slice(0, 8)
      .map<ClientProfileRecentAppointment>(appointment => ({
        id: appointment.id,
        scheduled_at: appointment.scheduled_at,
        status: appointment.status,
      })),
    recent_invoice_items: [...fact.invoiceItems]
      .sort((a, b) => String(b.invoice_date || '').localeCompare(String(a.invoice_date || '')))
      .slice(0, 8)
      .map<ClientProfileRecentInvoiceItem>(item => ({
        invoice_id: item.invoice_id,
        invoice_number: item.invoice_number,
        invoice_date: item.invoice_date,
        item_name: item.item_name,
        package_type: item.package_type || null,
        revenue: round(itemRevenue(item)),
        sessions_sold: round(numeric(item.sessions_sold)),
      })),
  };
}

function spendingByGroup(facts: PatientFacts[], labelForFact: (fact: PatientFacts) => string): ClientProfileDistribution[] {
  const grouped = new Map<string, { clients: Set<string>; revenue: number }>();

  for (const fact of facts) {
    const label = labelForFact(fact) || 'Unknown';
    const current = grouped.get(label) || { clients: new Set<string>(), revenue: 0 };
    current.clients.add(fact.row.patient_id);
    current.revenue += fact.row.lifetime_spending;
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .map(([label, value]) => ({
      label,
      revenue: round(value.revenue),
      clients: value.clients.size,
      average_spend: round(safeDivide(value.revenue, value.clients.size)),
    }))
    .sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label));
}

function spendingByPackage(facts: PatientFacts[]): ClientProfileDistribution[] {
  const grouped = new Map<string, { clients: Set<string>; revenue: number; sessions_sold: number }>();

  for (const fact of facts) {
    for (const item of fact.packageMix) {
      const current = grouped.get(item.label) || { clients: new Set<string>(), revenue: 0, sessions_sold: 0 };
      current.clients.add(fact.row.patient_id);
      current.revenue += item.revenue;
      current.sessions_sold += item.sessions_sold;
      grouped.set(item.label, current);
    }
  }

  return [...grouped.entries()]
    .map(([label, value]) => ({
      label,
      revenue: round(value.revenue),
      clients: value.clients.size,
      average_spend: round(safeDivide(value.revenue, value.clients.size)),
      sessions_sold: round(value.sessions_sold),
    }))
    .sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label));
}

function spendingByProductType(facts: PatientFacts[]): ClientProfileDistribution[] {
  return spendingByInvoiceItemGroup(facts, item => titleCase(productTypeForItem(item)));
}

function spendingByServiceCategory(facts: PatientFacts[]): ClientProfileDistribution[] {
  return spendingByInvoiceItemGroup(facts, item => (
    productTypeForItem(item) === 'service' ? serviceCategoryForItem(item) : null
  ));
}

function spendingByInvoiceItemGroup(facts: PatientFacts[], labelForItem: (item: InvoiceItemRow) => string | null): ClientProfileDistribution[] {
  const grouped = new Map<string, { clients: Set<string>; revenue: number; sessions_sold: number }>();

  for (const fact of facts) {
    for (const item of fact.invoiceItems) {
      const label = labelForItem(item) || 'Unassigned';
      const current = grouped.get(label) || { clients: new Set<string>(), revenue: 0, sessions_sold: 0 };
      current.clients.add(fact.row.patient_id);
      current.revenue += itemRevenue(item);
      current.sessions_sold += numeric(item.sessions_sold);
      grouped.set(label, current);
    }
  }

  return [...grouped.entries()]
    .map(([label, value]) => ({
      label,
      revenue: round(value.revenue),
      clients: value.clients.size,
      average_spend: round(safeDivide(value.revenue, value.clients.size)),
      sessions_sold: round(value.sessions_sold),
    }))
    .filter(item => item.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label));
}

function serviceLengthDistribution(rows: ClientProfileRow[]): ClientProfileServiceLengthDistribution[] {
  const grouped = new Map<string, { clients: number; spending: number }>();

  for (const row of rows) {
    const label = serviceLengthBucket(row);
    const current = grouped.get(label) || { clients: 0, spending: 0 };
    current.clients += 1;
    current.spending += row.lifetime_spending;
    grouped.set(label, current);
  }

  const order = ['No arrived visits', '1 visit only', '< 3 months', '3-6 months', '6-12 months', '12+ months'];
  return [...grouped.entries()]
    .map(([label, value]) => ({
      label,
      clients: value.clients,
      average_spend: round(safeDivide(value.spending, value.clients)),
    }))
    .sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
}

function packageMixFromItems(rows: InvoiceItemRow[]): ClientProfilePackageMix[] {
  const grouped = new Map<string, { revenue: number; sessions_sold: number; items: number }>();

  for (const row of rows) {
    const label = row.package_type || packageTypeFromSessions(row.sessions_sold) || 'Unassigned';
    const current = grouped.get(label) || { revenue: 0, sessions_sold: 0, items: 0 };
    current.revenue += itemRevenue(row);
    current.sessions_sold += numeric(row.sessions_sold);
    current.items += 1;
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .map(([label, value]) => ({
      label,
      revenue: round(value.revenue),
      sessions_sold: round(value.sessions_sold),
      items: value.items,
    }))
    .sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label));
}

function hydrateItemFallback(row: InvoiceItemRow): InvoiceItemRow {
  return {
    ...row,
    package_type: row.package_type || packageTypeFromSessions(row.sessions_sold),
  };
}

function productTypeForItem(row: InvoiceItemRow): 'service' | 'product' | 'overall' {
  const value = normalizeKey(row.analytics_category);
  if (value === 'service' || value === 'product') return value;
  return 'overall';
}

function serviceCategoryForItem(row: InvoiceItemRow) {
  return row.service_category || null;
}

function titleCase(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

function insightBadges(row: ClientProfileRow, p75Spend: number, averageLifetimeSpend: number) {
  const badges: string[] = [];

  if (row.status === 'at_risk' && row.lifetime_spending >= averageLifetimeSpend && row.lifetime_spending > 0) {
    badges.push('High-value at risk');
  }
  if (row.status === 'active' && row.service_days >= 365) {
    badges.push('Long-term active');
  } else if (row.service_days >= 365) {
    badges.push('Long-term client');
  }
  if (row.arrived_visits === 1) {
    badges.push('One-visit client');
  }
  if (row.arrived_visits === 0) {
    badges.push('No arrived visits');
  }
  if (row.lifetime_spending >= p75Spend && row.lifetime_spending > 0) {
    badges.push('Top spender');
  }

  return badges.slice(0, 3);
}

function resolveLocations(visibleLocations: LocationOption[], requestedLocationId?: string | 'all') {
  if (!requestedLocationId || requestedLocationId === 'all') {
    return visibleLocations;
  }

  const location = visibleLocations.find(item => item.id === requestedLocationId);
  if (!location) {
    throw new ValidationError('You do not have access to the selected location.');
  }

  return [location];
}

function selectFact(facts: PatientFacts[], patientId?: string) {
  if (patientId) {
    return facts.find(fact => fact.row.patient_id === patientId) || facts[0] || null;
  }
  return facts[0] || null;
}

function statusForLatestVisit(daysSinceLatestVisit: number | null, activeWindowDays: number): ClientProfileStatus {
  if (daysSinceLatestVisit === null) return 'inactive';
  if (daysSinceLatestVisit < activeWindowDays) return 'active';
  if (daysSinceLatestVisit <= AT_RISK_WINDOW_DAYS) return 'at_risk';
  return 'inactive';
}

function ageGroupForPatient(patient: PatientRow, invoiceItems: InvoiceItemRow[]) {
  const grouped = new Map<string, number>();
  for (const item of invoiceItems) {
    const ageGroup = normalizeClientAgeGroup(item.age_group);
    if (!ageGroup) continue;
    grouped.set(ageGroup, (grouped.get(ageGroup) || 0) + itemRevenue(item));
  }

  const topAgeGroup = [...grouped.entries()].sort(([, a], [, b]) => b - a)[0]?.[0];
  return topAgeGroup || ageGroupFromDob(patient.date_of_birth) || 'Unknown';
}

function ageGroupFromDob(dateOfBirth: string | null) {
  if (!dateOfBirth) return null;
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const birthdayPassed = today.getMonth() > birthDate.getMonth()
    || (today.getMonth() === birthDate.getMonth() && today.getDate() >= birthDate.getDate());
  if (!birthdayPassed) age -= 1;

  if (age < 30) return '0-29';
  if (age < 60) return '30-59';
  if (age < 75) return '60-74';
  return '75+';
}

function serviceLengthBucket(row: ClientProfileRow) {
  if (row.arrived_visits === 0) return 'No arrived visits';
  if (row.arrived_visits === 1) return '1 visit only';
  if (row.service_days < 92) return '< 3 months';
  if (row.service_days < 183) return '3-6 months';
  if (row.service_days < 365) return '6-12 months';
  return '12+ months';
}

function itemRevenue(row: InvoiceItemRow) {
  const paid = Number(row.payments_applied);
  if (row.payments_applied !== null && row.payments_applied !== undefined && row.payments_applied !== '' && Number.isFinite(paid)) {
    return paid;
  }
  return numeric(row.invoice_revenue);
}

function fullName(patient: PatientRow) {
  return `${patient.first_name || ''} ${patient.last_name || ''}`.trim() || patient.patient_code;
}

function sortClientRows(a: ClientProfileRow, b: ClientProfileRow) {
  if (a.status !== b.status) {
    const order: Record<ClientProfileStatus, number> = { active: 0, at_risk: 1, inactive: 2 };
    return order[a.status] - order[b.status];
  }

  return b.lifetime_spending - a.lifetime_spending || a.full_name.localeCompare(b.full_name);
}

function daysBetween(from: string, to: string) {
  const start = new Date(`${from.slice(0, 10)}T00:00:00.000Z`);
  const end = new Date(`${to.slice(0, 10)}T00:00:00.000Z`);
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000));
}

function groupBy<T>(rows: T[], keyForRow: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyForRow(row);
    grouped.set(key, [...(grouped.get(key) || []), row]);
  }
  return grouped;
}

function uniqueSorted(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function orderedAgeGroups(values: Array<string | null | undefined>) {
  const present = new Set(values.map(value => normalizeClientAgeGroup(value) || 'Unknown'));
  return CLIENT_AGE_GROUPS.filter(group => present.has(group));
}

function normalizeFilterValue(value: string | undefined) {
  if (!value || value === 'all') return '';
  return value;
}

function normalizeMvAgeGroup(value: string | null | undefined) {
  const normalized = normalizeClientAgeGroup(value);
  if (!normalized || normalized.toLowerCase() === 'unknown') return null;
  return normalized;
}

function normalizeClientAgeGroup(value: string | null | undefined) {
  const normalized = String(value || '').trim();
  if (!normalized) return null;
  if (CLIENT_AGE_GROUPS.includes(normalized)) return normalized;

  const match = normalized.match(/^(\d+)\s*-\s*(\d+)$/);
  if (match) {
    const lower = Number(match[1]);
    if (lower < 30) return '0-29';
    if (lower < 60) return '30-59';
    if (lower < 75) return '60-74';
    return '75+';
  }

  const plusMatch = normalized.match(/^(\d+)\s*\+$/);
  if (plusMatch) {
    const lower = Number(plusMatch[1]);
    if (lower < 30) return '0-29';
    if (lower < 60) return '30-59';
    if (lower < 75) return '60-74';
    return '75+';
  }

  return normalized.toLowerCase() === 'unknown' ? 'Unknown' : null;
}

function normalizeKey(value: string | null | undefined) {
  return String(value || '').trim().toLowerCase();
}

function packageTypeFromSessions(value: unknown) {
  const sessions = numeric(value);
  if (sessions === 1) return 'Single session';
  if (sessions === 3) return '3ss package';
  if (sessions === 6) return '6ss package';
  if (sessions === 10) return '10ss package';
  if (sessions === 13) return '12ss package';
  return null;
}

function percentile(values: number[], percentileValue: number) {
  const sorted = values.filter(value => Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * percentileValue) - 1));
  return sorted[index];
}

function emptyReport(activeWindowDays: number, asOf: string, locations: LocationOption[]): ClientProfileReport {
  return {
    active_window_days: activeWindowDays,
    as_of: asOf,
    summary: {
      total_clients: 0,
      active_clients: 0,
      at_risk_clients: 0,
      inactive_clients: 0,
      lifetime_spending: 0,
      average_lifetime_spend_per_client: 0,
      average_service_days: 0,
    },
    clients: [],
    top_spending_clients: [],
    high_value_at_risk_clients: [],
    spending_by_age_group: [],
    spending_by_package: [],
    spending_by_product_type: [],
    spending_by_service_category: [],
    new_customers_by_month: [],
    service_length_distribution: [],
    selected_client: null,
    filter_options: {
      locations: locations.map(location => ({ id: location.id, name: location.name })),
      age_groups: [],
      packages: [],
      product_types: ['overall', 'service', 'product'],
      service_categories: [],
    },
  };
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
