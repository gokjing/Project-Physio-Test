import { AnalyticsDateRange, AnalyticsProductType, AnalyticsServiceType } from '../../types/analytics';
import { numeric, round, percent, daysInMonth, monthStart } from '../analytics/helpers';
import { createAdminClient } from '../supabase/server';
import { clientSourceCategoryLabel } from '../analytics/performance-overview';

interface DailyOverviewFilters {
  productType?: AnalyticsProductType | null;
  therapistId?: string | null;
  serviceCategory?: string | null;
  serviceType?: AnalyticsServiceType | null;
}

type AppointmentAnalyticsRow = {
  appointment_id: string;
  location_id: string;
  patient_id: string | null;
  employee_id: string | null;
  scheduled_at: string;
  status: 'completed' | 'cancelled' | 'no_show';
  client_source_category: string | null;
  service_category: string | null;
  service_type?: AnalyticsServiceType | null;
  client_type: 'new' | 'repeat' | string | null;
  is_completed: boolean;
};

type InvoiceItemAnalyticsRow = {
  invoice_date?: string | null;
  payments_applied: unknown;
  sessions_sold: unknown;
  analytics_category?: AnalyticsProductType | null;
  service_type?: AnalyticsServiceType | null;
  service_category?: string | null;
  patient_id?: string | null;
  patient_acquired_at?: string | null;
  patient_created_at?: string | null;
  client_source_category?: string | null;
};

type TargetRow = {
  target_month: string;
  target_revenue: unknown;
  target_sessions: unknown;
  product_type?: AnalyticsProductType | null;
  service_category?: string | null;
};

export interface OperationsDailyOverview {
  date_range: AnalyticsDateRange;
  service_type: AnalyticsServiceType | null;
  service_category: string | null;
  kpis: {
    delivered_sessions: number;
    new_clients: number;
    repeat_clients: number;
    actual_revenue: number;
    average_daily_revenue_target: number;
    daily_revenue_target_achieved: number;
    actual_sessions_sold: number;
    average_daily_sessions_target: number;
    daily_sessions_target_achieved: number;
  };
  client_source_distribution: Array<{ label: string; value: number }>;
  client_type_sessions_distribution?: Array<{ label: string; value: number; revenue: number }>;
  new_client_sources_distribution?: Array<{ label: string; value: number; revenue: number }>;
  service_category_by_therapist: {
    therapists: string[];
    categories: Array<{
      label: string;
      values: number[];
    }>;
  };
  appointment_density: Array<{
    day_of_week: number;
    hour: number;
    status: 'completed' | 'cancelled' | 'no_show';
    count: number;
  }>;
}

const APPOINTMENT_SELECT = 'appointment_id,location_id,patient_id,employee_id,scheduled_at,status,client_source_category,service_category,service_type,client_type,is_completed';
const APPOINTMENT_COMPAT_SELECT = 'appointment_id,location_id,patient_id,employee_id,scheduled_at,status,client_source_category,client_type,service_category,is_completed';
const INVOICE_ITEM_SELECT = 'invoice_date,payments_applied,sessions_sold,analytics_category,service_type,service_category,patient_id,patient_acquired_at,patient_created_at,client_source_category';
const INVOICE_ITEM_COMPAT_SELECT = 'invoice_date,payments_applied,sessions_sold,analytics_category,service_category,patient_id,patient_acquired_at,patient_created_at,client_source_category';
const TARGET_SELECT = 'target_month,target_revenue,target_sessions,product_type,service_category';
const TARGET_COMPAT_SELECT = 'target_month,target_revenue,target_sessions';

function isMissingColumnError(error: any, column: string) {
  const message = String(error?.message || '');
  return error?.code === '42703' || message.includes(column) || message.includes('schema cache');
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function selectedDayCount(range: AnalyticsDateRange) {
  const from = new Date(`${range.from}T00:00:00.000Z`);
  const to = new Date(`${range.to}T00:00:00.000Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return 1;
  return Math.max(1, Math.floor((to.getTime() - from.getTime()) / 86400000) + 1);
}

function selectedDaysByMonth(range: AnalyticsDateRange) {
  const counts = new Map<string, number>();
  let current = new Date(`${range.from}T00:00:00.000Z`);
  const end = new Date(`${range.to}T00:00:00.000Z`);

  while (current <= end) {
    const key = monthStart(isoDate(current));
    counts.set(key, (counts.get(key) || 0) + 1);
    current = addDays(current, 1);
  }

  return counts;
}

function serviceTypeForRow(row: Partial<InvoiceItemAnalyticsRow | AppointmentAnalyticsRow>) {
  if (row.service_type) return row.service_type;
  if ('analytics_category' in row && row.analytics_category === 'service') return 'At Center';
  if ('service_category' in row && row.service_category) return 'At Center';
  return null;
}

async function fetchAppointments(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  filters: DailyOverviewFilters
) {
  const runQuery = (selectColumns: string) => {
    let query: any = supabase
      .from('mv_appointments_analytics')
      .select(selectColumns)
      .gte('scheduled_at', `${range.from}T00:00:00`)
      .lte('scheduled_at', `${range.to}T23:59:59`);

    if (locationId && locationId !== 'all') {
      query = query.eq('location_id', locationId);
    }

    if (filters.therapistId) {
      query = query.eq('employee_id', filters.therapistId);
    }

    if (filters.serviceCategory) {
      query = query.eq('service_category', filters.serviceCategory);
    }

    return query;
  };

  const withServiceType = await runQuery(APPOINTMENT_SELECT);
  let rows: AppointmentAnalyticsRow[];

  if (!withServiceType.error) {
    rows = (withServiceType.data || []) as AppointmentAnalyticsRow[];
  } else if (isMissingColumnError(withServiceType.error, 'service_type')) {
    const withoutServiceType = await runQuery(APPOINTMENT_COMPAT_SELECT);
    if (withoutServiceType.error) throw withoutServiceType.error;
    rows = ((withoutServiceType.data || []) as AppointmentAnalyticsRow[]).map(row => ({
      ...row,
      service_type: serviceTypeForRow(row),
    }));
  } else {
    throw withServiceType.error;
  }

  if (!filters.serviceType) return rows;
  return rows.filter(row => serviceTypeForRow(row) === filters.serviceType);
}

async function fetchInvoiceItems(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  filters: DailyOverviewFilters
) {
  const productType = filters.productType || 'overall';
  const requiresServiceRows = Boolean(filters.serviceType || filters.serviceCategory);

  const runQuery = (selectColumns: string) => {
    let query: any = supabase
      .from('mv_invoice_item_analytics')
      .select(selectColumns)
      .gte('invoice_date', range.from)
      .lte('invoice_date', range.to);

    if (locationId && locationId !== 'all') {
      query = query.eq('location_id', locationId);
    }

    if (productType !== 'overall') {
      query = query.eq('analytics_category', productType);
    } else if (requiresServiceRows) {
      query = query.eq('analytics_category', 'service');
    }

    if (filters.serviceCategory) {
      query = query.eq('service_category', filters.serviceCategory);
    }

    return query;
  };

  const withServiceType = await runQuery(INVOICE_ITEM_SELECT);
  let rows: InvoiceItemAnalyticsRow[];

  if (!withServiceType.error) {
    rows = (withServiceType.data || []) as InvoiceItemAnalyticsRow[];
  } else if (isMissingColumnError(withServiceType.error, 'service_type')) {
    const withoutServiceType = await runQuery(INVOICE_ITEM_COMPAT_SELECT);
    if (withoutServiceType.error) throw withoutServiceType.error;
    rows = ((withoutServiceType.data || []) as InvoiceItemAnalyticsRow[]).map(row => ({
      ...row,
      service_type: serviceTypeForRow(row),
    }));
  } else {
    throw withServiceType.error;
  }

  if (!filters.serviceType) return rows;
  return rows.filter(row => serviceTypeForRow(row) === filters.serviceType);
}

function filterTargetRows(rows: TargetRow[], productType: AnalyticsProductType, serviceCategory: string | null) {
  return rows.filter(row => {
    const rowProductType = row.product_type || 'service';
    const rowServiceCategory = row.service_category || null;

    if (productType === 'overall') {
      return rowProductType === 'service' || rowProductType === 'product';
    }

    if (productType === 'product') {
      return rowProductType === 'product';
    }

    if (rowProductType !== 'service') return false;
    if (!serviceCategory) return true;
    return rowServiceCategory === serviceCategory;
  });
}

async function fetchTargets(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  productType: AnalyticsProductType,
  serviceCategory: string | null
) {
  let queryWithDimensions: any = supabase
    .from('monthly_targets')
    .select(TARGET_SELECT)
    .gte('target_month', monthStart(range.from))
    .lte('target_month', monthStart(range.to));

  if (locationId && locationId !== 'all') {
    queryWithDimensions = queryWithDimensions.eq('location_id', locationId);
  }

  const withDimensions = await queryWithDimensions;
  if (!withDimensions.error) {
    return filterTargetRows((withDimensions.data || []) as TargetRow[], productType, serviceCategory);
  }

  if (!isMissingColumnError(withDimensions.error, 'product_type') && !isMissingColumnError(withDimensions.error, 'service_category')) {
    throw withDimensions.error;
  }

  let queryWithoutDimensions: any = supabase
    .from('monthly_targets')
    .select(TARGET_COMPAT_SELECT)
    .gte('target_month', monthStart(range.from))
    .lte('target_month', monthStart(range.to));

  if (locationId && locationId !== 'all') {
    queryWithoutDimensions = queryWithoutDimensions.eq('location_id', locationId);
  }

  const withoutDimensions = await queryWithoutDimensions;
  if (withoutDimensions.error) throw withoutDimensions.error;

  const legacyPhysiotherapyTargets = ((withoutDimensions.data || []) as TargetRow[]).map(row => ({
    ...row,
    product_type: 'service' as const,
    service_category: 'Physiotherapy',
  }));

  return filterTargetRows(legacyPhysiotherapyTargets, productType, serviceCategory);
}

function averageDailyTargets(targetRows: TargetRow[], range: AnalyticsDateRange, productType: AnalyticsProductType) {
  const daysByMonth = selectedDaysByMonth(range);
  const dayCount = selectedDayCount(range);
  const targetByMonth = new Map<string, { revenue: number; sessions: number }>();

  for (const row of targetRows) {
    const key = monthStart(row.target_month);
    const current = targetByMonth.get(key) || { revenue: 0, sessions: 0 };
    current.revenue += numeric(row.target_revenue);
    current.sessions += productType === 'product' ? 0 : numeric(row.target_sessions);
    targetByMonth.set(key, current);
  }

  let revenue = 0;
  let sessions = 0;
  for (const [month, selectedDays] of daysByMonth.entries()) {
    const target = targetByMonth.get(month) || { revenue: 0, sessions: 0 };
    revenue += (target.revenue / daysInMonth(month)) * selectedDays;
    sessions += (target.sessions / daysInMonth(month)) * selectedDays;
  }

  return {
    revenue: round(revenue / dayCount),
    sessions: round(sessions),
  };
}

function salesActuals(rows: InvoiceItemAnalyticsRow[], serviceOnly: boolean) {
  const revenue = rows.reduce((total, row) => total + numeric(row.payments_applied), 0);
  const sessions = rows.reduce((total, row) => {
    if (!serviceOnly && row.analytics_category !== 'service') return total;
    return total + numeric(row.sessions_sold);
  }, 0);

  return {
    revenue: round(revenue),
    sessions: round(sessions),
  };
}

function paidClientMixDistribution(rows: InvoiceItemAnalyticsRow[], range: AnalyticsDateRange) {
  const grouped = new Map<string, { amount: number; sessions: number }>();
  grouped.set('New Client', { amount: 0, sessions: 0 });
  grouped.set('Existing Client', { amount: 0, sessions: 0 });

  for (const row of rows) {
    const amount = numeric(row.payments_applied);
    const sessions = numeric(row.sessions_sold);
    if (amount <= 0 && sessions <= 0) continue;

    const patientAcquiredDate = row.patient_acquired_at || row.patient_created_at;
    const acquiredDateStr = patientAcquiredDate ? String(patientAcquiredDate).slice(0, 10) : '';
    const isNew = acquiredDateStr >= range.from && acquiredDateStr <= range.to;
    const label = isNew ? 'New Client' : 'Existing Client';

    const current = grouped.get(label)!;
    current.amount += amount;
    current.sessions += sessions;
  }

  return [...grouped.entries()]
    .map(([label, val]) => ({
      label,
      value: round(val.sessions),
      revenue: round(val.amount),
    }));
}

function newPaidClientSourcesDistribution(rows: InvoiceItemAnalyticsRow[], range: AnalyticsDateRange) {
  const grouped = new Map<string, { amount: number; sessions: number }>();

  for (const row of rows) {
    const amount = numeric(row.payments_applied);
    const sessions = numeric(row.sessions_sold);
    if (amount <= 0 && sessions <= 0) continue;

    const patientAcquiredDate = row.patient_acquired_at || row.patient_created_at;
    const acquiredDateStr = patientAcquiredDate ? String(patientAcquiredDate).slice(0, 10) : '';
    const isNew = acquiredDateStr >= range.from && acquiredDateStr <= range.to;
    if (!isNew) continue;

    const label = clientSourceCategoryLabel(row.client_source_category);
    const current = grouped.get(label) || { amount: 0, sessions: 0 };
    current.amount += amount;
    current.sessions += sessions;
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .sort(([, a], [, b]) => b.sessions - a.sessions)
    .map(([label, val]) => ({
      label,
      value: round(val.sessions),
      revenue: round(val.amount),
    }));
}

export async function getOperationsDailyOverview(
  locationId: string,
  range: AnalyticsDateRange,
  filters: DailyOverviewFilters = {}
): Promise<OperationsDailyOverview> {
  const supabase = createAdminClient();
  const productType = filters.productType || 'overall';
  const serviceType = productType === 'product' ? null : filters.serviceType || null;
  const serviceCategory = filters.serviceCategory || null;
  const targetProductType: AnalyticsProductType = productType === 'product'
    ? 'product'
    : serviceType || serviceCategory
      ? 'service'
      : productType;
  const serviceOnlyActuals = Boolean(serviceType || serviceCategory);

  const [appointments, invoiceItems, targetRows] = await Promise.all([
    fetchAppointments(supabase, locationId, range, filters),
    fetchInvoiceItems(supabase, locationId, range, filters),
    fetchTargets(supabase, locationId, range, targetProductType, serviceCategory),
  ]);

  const completedAppts = appointments.filter((a: AppointmentAnalyticsRow) => a.is_completed);
  const deliveredSessionsCount = completedAppts.length;

  const patientTypeMap = new Map<string, 'new' | 'repeat'>();
  for (const appointment of completedAppts) {
    if (!appointment.patient_id) continue;
    const current = patientTypeMap.get(appointment.patient_id);
    if (current === 'new') continue;
    patientTypeMap.set(appointment.patient_id, appointment.client_type === 'new' ? 'new' : 'repeat');
  }

  const newClientsCount = [...patientTypeMap.values()].filter(type => type === 'new').length;
  const repeatClientsCount = [...patientTypeMap.values()].filter(type => type === 'repeat').length;

  const patientSourceMap = new Map<string, string>();
  for (const appointment of completedAppts) {
    if (!appointment.patient_id) continue;
    patientSourceMap.set(appointment.patient_id, appointment.client_source_category || 'other');
  }

  const groupedCounts = new Map<string, number>();
  const categories = ['Referrals', 'Walk-In', 'Marketing', 'Social Media', 'Patient Referral', 'Other'];
  for (const cat of categories) {
    groupedCounts.set(cat, 0);
  }

  for (const source of patientSourceMap.values()) {
    const normalized = String(source || '').trim().toLowerCase();
    let label = 'Other';
    if (normalized === 'referral' || normalized === 'referrals') {
      label = 'Referrals';
    } else if (normalized === 'walk_in' || normalized === 'walk-in') {
      label = 'Walk-In';
    } else if (normalized === 'marketing') {
      label = 'Marketing';
    } else if (normalized === 'social_media' || normalized === 'social media') {
      label = 'Social Media';
    } else if (normalized === 'patients' || normalized === 'patient referral' || normalized === 'patient_referral') {
      label = 'Patient Referral';
    }
    groupedCounts.set(label, (groupedCounts.get(label) || 0) + 1);
  }

  const clientSourceDistribution = categories
    .map(label => ({
      label,
      value: groupedCounts.get(label) || 0,
    }))
    .sort((a, b) => b.value - a.value);

  const employeeIds = [...new Set(completedAppts.map((a: AppointmentAnalyticsRow) => a.employee_id).filter(Boolean))] as string[];
  const therapistNames = new Map<string, string>();

  if (employeeIds.length > 0) {
    const { data: emps, error: empError } = await supabase
      .from('employees')
      .select('id,full_name')
      .in('id', employeeIds);

    if (!empError) {
      (emps || []).forEach((e: any) => {
        therapistNames.set(e.id, e.full_name);
      });
    }

    const missingIds = employeeIds.filter(id => !therapistNames.has(id));
    if (missingIds.length > 0) {
      const { data: legacyTherapists } = await supabase
        .from('therapists')
        .select('id,full_name')
        .in('id', missingIds);

      (legacyTherapists || []).forEach((e: any) => {
        therapistNames.set(e.id, e.full_name);
      });
    }
  }

  const therapistGroupMap = new Map<string, Map<string, number>>();
  const categoriesSet = new Set<string>();

  completedAppts.forEach((a: AppointmentAnalyticsRow) => {
    const tId = a.employee_id || 'unassigned';
    const tName = therapistNames.get(tId) || (tId === 'unassigned' ? 'Unassigned' : 'Unknown');
    const sCat = a.service_category || 'Unassigned';

    categoriesSet.add(sCat);

    const therapistMap = therapistGroupMap.get(tName) || new Map<string, number>();
    therapistMap.set(sCat, (therapistMap.get(sCat) || 0) + 1);
    therapistGroupMap.set(tName, therapistMap);
  });

  const uniqueTherapistNames = [...therapistGroupMap.keys()].sort();
  const serviceCategoriesList = [...categoriesSet].sort();

  const serviceCategoryByTherapist = {
    therapists: uniqueTherapistNames,
    categories: serviceCategoriesList.map(cat => ({
      label: cat,
      values: uniqueTherapistNames.map(name => therapistGroupMap.get(name)?.get(cat) || 0),
    })),
  };

  const densityMap = new Map<string, number>();
  for (const appt of appointments) {
    const date = new Date(appt.scheduled_at);
    const utcDay = date.getUTCDay();
    const day = utcDay === 0 ? 7 : utcDay;
    const hour = date.getUTCHours();
    const status = appt.status;

    const key = `${day}-${hour}-${status}`;
    densityMap.set(key, (densityMap.get(key) || 0) + 1);
  }

  const appointmentDensity = [...densityMap.entries()].map(([key, count]) => {
    const [day_of_week, hour, status] = key.split('-');
    return {
      day_of_week: Number(day_of_week),
      hour: Number(hour),
      status: status as any,
      count,
    };
  });

  const actualDaily = salesActuals(invoiceItems, serviceOnlyActuals);
  const averageDailyTarget = averageDailyTargets(targetRows, range, targetProductType);

  return {
    date_range: range,
    service_type: serviceType,
    service_category: serviceCategory,
    kpis: {
      delivered_sessions: deliveredSessionsCount,
      new_clients: newClientsCount,
      repeat_clients: repeatClientsCount,
      actual_revenue: actualDaily.revenue,
      average_daily_revenue_target: averageDailyTarget.revenue,
      daily_revenue_target_achieved: percent(actualDaily.revenue, averageDailyTarget.revenue),
      actual_sessions_sold: actualDaily.sessions,
      average_daily_sessions_target: averageDailyTarget.sessions,
      daily_sessions_target_achieved: percent(actualDaily.sessions, averageDailyTarget.sessions),
    },
    client_source_distribution: clientSourceDistribution,
    client_type_sessions_distribution: paidClientMixDistribution(invoiceItems, range),
    new_client_sources_distribution: newPaidClientSourcesDistribution(invoiceItems, range),
    service_category_by_therapist: serviceCategoryByTherapist,
    appointment_density: appointmentDensity,
  };
}
