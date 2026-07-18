import { createAdminClient } from '../supabase/server';
import { AnalyticsDateRange, AnalyticsProductType, AnalyticsServiceType, DailyPerformance, DailyPerformanceRow, DistributionMetric } from '../../types/analytics';
import { getMTDRange, getSameMTDLastYearRange, monthStart, numeric, percent, proratedMonthTarget, round } from './helpers';
import { listTherapistProfiles } from './therapist-performance';
import { clientSourceCategoryLabel, packageTypeForRow, hydratePackageTypesFromMapping } from './performance-overview';

interface DailyFilters {
  productType?: AnalyticsProductType;
  serviceType?: AnalyticsServiceType | null;
  serviceCategory?: string | null;
  therapistId?: string | null;
}

type InvoiceItemAnalyticsRow = {
  invoice_date?: string | null;
  payments_applied: unknown;
  sessions_sold: unknown;
  analytics_category?: string | null;
  service_type?: string | null;
  service_category?: string | null;
  practitioner?: string | null;
  package_type?: string | null;
  client_source_category?: string | null;
  item_name?: string | null;
  patient_id?: string | null;
  patient_acquired_at?: string | null;
  patient_created_at?: string | null;
};

type TargetRow = {
  target_revenue: unknown;
  target_sessions: unknown;
  product_type?: AnalyticsProductType | null;
  service_category?: string | null;
};

const TARGET_SELECT = 'target_revenue,target_sessions,product_type,service_category';
const TARGET_COMPAT_SELECT = 'target_revenue,target_sessions';
const INVOICE_ITEM_SELECT = 'invoice_date,payments_applied,sessions_sold,analytics_category,service_type,service_category,practitioner,package_type,client_source_category,item_name,patient_id,patient_acquired_at,patient_created_at';
const INVOICE_ITEM_COMPAT_SELECT = 'invoice_date,payments_applied,sessions_sold,analytics_category,service_category,practitioner,client_source_category,item_name,patient_id,patient_acquired_at,patient_created_at';

async function fetchMonthlyTargets(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  targetMonth: string,
  productType: AnalyticsProductType,
  serviceCategory: string | null
) {
  let queryWithDimensions = supabase
    .from('monthly_targets')
    .select(TARGET_SELECT)
    .eq('target_month', targetMonth);

  if (locationId && locationId !== 'all') {
    queryWithDimensions = queryWithDimensions.eq('location_id', locationId);
  }

  const withDimensions = await queryWithDimensions;

  if (!withDimensions.error) {
    return filterTargetRows((withDimensions.data || []) as TargetRow[], productType, serviceCategory);
  }

  const message = String(withDimensions.error.message || '');
  if (!message.includes('product_type') && !message.includes('service_category')) {
    throw withDimensions.error;
  }

  let queryWithoutDimensions = supabase
    .from('monthly_targets')
    .select(TARGET_COMPAT_SELECT)
    .eq('target_month', targetMonth);

  if (locationId && locationId !== 'all') {
    queryWithoutDimensions = queryWithoutDimensions.eq('location_id', locationId);
  }

  const withoutDimensions = await queryWithoutDimensions;

  if (withoutDimensions.error) {
    throw withoutDimensions.error;
  }

  const legacyPhysiotherapyTargets = ((withoutDimensions.data || []) as TargetRow[]).map(row => ({
    ...row,
    product_type: 'service' as const,
    service_category: 'Physiotherapy',
  }));

  return filterTargetRows(legacyPhysiotherapyTargets, productType, serviceCategory);
}

function filterTargetRows(rows: TargetRow[], selectedProductType: AnalyticsProductType, selectedServiceCategory: string | null) {
  return rows.filter(row => {
    const productType = row.product_type || 'service';
    const serviceCategory = row.service_category || null;

    if (selectedProductType === 'overall') {
      return productType === 'service' || productType === 'product';
    }

    if (selectedProductType === 'product') {
      return productType === 'product';
    }

    if (productType !== 'service') {
      return false;
    }

    if (!selectedServiceCategory) {
      return true;
    }

    return serviceCategory === selectedServiceCategory;
  });
}

async function fetchInvoiceItems(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  productType: AnalyticsProductType,
  serviceType: AnalyticsServiceType | null,
  serviceCategory: string | null
) {
  const rows = await fetchInvoiceItemsWithSelect(
    supabase,
    locationId,
    range,
    productType,
    serviceCategory,
    INVOICE_ITEM_SELECT
  );

  const hydrated = await hydratePackageTypesFromMapping(supabase, rows as any);

  return filterRowsByServiceType(hydrated as any, serviceType);
}

function normalizeName(value: string | null | undefined) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function therapistNameForId(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  therapistId: string | null
) {
  if (!therapistId) return null;
  const profiles = await listTherapistProfiles(supabase, locationId, range, therapistId);
  return profiles[0]?.full_name || null;
}

async function fetchInvoiceItemsWithSelect(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  productType: AnalyticsProductType,
  serviceCategory: string | null,
  selectColumns: string
): Promise<InvoiceItemAnalyticsRow[]> {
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
  }

  if (productType === 'service' && serviceCategory) {
    query = query.eq('service_category', serviceCategory);
  }

  const result = await query;

  if (result.error) {
    if (selectColumns !== INVOICE_ITEM_COMPAT_SELECT && String(result.error.message || '').includes('service_type')) {
      return fetchInvoiceItemsWithSelect(
        supabase,
        locationId,
        range,
        productType,
        serviceCategory,
        INVOICE_ITEM_COMPAT_SELECT
      );
    }
    throw result.error;
  }

  return ((result.data || []) as InvoiceItemAnalyticsRow[]).map(row => ({
    ...row,
    service_type: serviceTypeForRow(row),
  }));
}

function serviceTypeForRow(row: Partial<InvoiceItemAnalyticsRow>) {
  if (row.service_type) return row.service_type;
  return row.analytics_category === 'service' ? 'At Center' : null;
}

function filterRowsByServiceType(rows: InvoiceItemAnalyticsRow[], serviceType: AnalyticsServiceType | null) {
  if (!serviceType) return rows;
  return rows.filter(row => serviceTypeForRow(row) === serviceType);
}

function dailyRowsFromItems(rows: InvoiceItemAnalyticsRow[]): DailyPerformanceRow[] {
  const grouped = new Map<string, { revenue: number; sessions_sold: number }>();

  for (const row of rows) {
    if (!row.invoice_date) continue;

    const date = row.invoice_date.slice(0, 10);
    const current = grouped.get(date) || { revenue: 0, sessions_sold: 0 };
    current.revenue += numeric(row.payments_applied);
    current.sessions_sold += numeric(row.sessions_sold);
    grouped.set(date, current);
  }

  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({
      date,
      revenue: round(value.revenue),
      sessions_sold: round(value.sessions_sold),
    }));
}

function serviceTypeDistribution(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { value: number; revenue: number }>();

  for (const row of rows) {
    if (row.analytics_category !== 'service') continue;

    const sessionsSold = numeric(row.sessions_sold);
    if (sessionsSold <= 0) continue;

    const label = serviceTypeForRow(row) || 'Unassigned';
    const current = grouped.get(label) || { value: 0, revenue: 0 };
    current.value += sessionsSold;
    current.revenue += numeric(row.payments_applied);
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .sort(([, a], [, b]) => b.value - a.value)
    .map(([label, val]) => ({ label, value: round(val.value), revenue: round(val.revenue) }));
}

function serviceCategoryDistribution(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { value: number; revenue: number }>();

  for (const row of rows) {
    if (row.analytics_category !== 'service') continue;

    const sessionsSold = numeric(row.sessions_sold);
    if (sessionsSold <= 0) continue;

    const label = row.service_category || 'Unassigned';
    const current = grouped.get(label) || { value: 0, revenue: 0 };
    current.value += sessionsSold;
    current.revenue += numeric(row.payments_applied);
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .sort(([, a], [, b]) => b.value - a.value)
    .map(([label, val]) => ({ label, value: round(val.value), revenue: round(val.revenue) }));
}

function clientSourcesDistributionBySessions(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { amount: number; sessions: number }>();

  for (const row of rows) {
    const amount = numeric(row.payments_applied);
    const sessions = numeric(row.sessions_sold);
    if (amount <= 0 && sessions <= 0) continue;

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

function packageDistributionBySessions(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { amount: number; sessions: number }>();

  for (const row of rows) {
    const packageType = packageTypeForRow(row as any);
    if (!packageType) continue;

    const amount = numeric(row.payments_applied);
    const sessions = numeric(row.sessions_sold);
    if (amount <= 0 && sessions <= 0) continue;

    const current = grouped.get(packageType) || { amount: 0, sessions: 0 };
    current.amount += amount;
    current.sessions += sessions;
    grouped.set(packageType, current);
  }

  return [...grouped.entries()]
    .sort(([, a], [, b]) => b.sessions - a.sessions)
    .map(([label, val]) => ({
      label,
      value: round(val.sessions),
      revenue: round(val.amount),
    }));
}

function clientTypeSessionsDistribution(rows: InvoiceItemAnalyticsRow[], range: AnalyticsDateRange): DistributionMetric[] {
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

function newClientSourcesDistribution(rows: InvoiceItemAnalyticsRow[], range: AnalyticsDateRange): DistributionMetric[] {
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

export async function getDailyPerformance(
  locationId: string,
  selectedRange: AnalyticsDateRange,
  filters: DailyFilters = {}
): Promise<DailyPerformance> {
  const supabase = createAdminClient();
  const productType = filters.productType || 'overall';
  const serviceType = productType === 'product' ? null : filters.serviceType || null;
  const serviceCategory = filters.serviceCategory || null;
  const therapistId = filters.therapistId || null;
  const effectiveProductType = serviceType && productType === 'overall' ? 'service' : productType;
  const range = getMTDRange(selectedRange.to);
  const sameMtdLastYearRange = getSameMTDLastYearRange(range.to);

  let dailyQuery: any = supabase
    .from('mv_sales_sessions_daily')
    .select('date,revenue,sessions_sold')
    .eq('dashboard_category', effectiveProductType)
    .gte('date', range.from)
    .lte('date', range.to)
    .order('date', { ascending: true });

  if (locationId && locationId !== 'all') {
    dailyQuery = dailyQuery.eq('location_id', locationId);
  }

  if (effectiveProductType === 'service' && serviceCategory) {
    dailyQuery = dailyQuery.eq('service_category', serviceCategory);
  }

  let lastYearDailyQuery: any = supabase
    .from('mv_sales_sessions_daily')
    .select('date,revenue,sessions_sold')
    .eq('dashboard_category', effectiveProductType)
    .gte('date', sameMtdLastYearRange.from)
    .lte('date', sameMtdLastYearRange.to);

  if (locationId && locationId !== 'all') {
    lastYearDailyQuery = lastYearDailyQuery.eq('location_id', locationId);
  }

  if (effectiveProductType === 'service' && serviceCategory) {
    lastYearDailyQuery = lastYearDailyQuery.eq('service_category', serviceCategory);
  }

  const [dailyResult, targetRows, lastYearDailyResult, rawItemRows, rawLastYearItemRows, therapistName] = await Promise.all([
    dailyQuery,
    fetchMonthlyTargets(supabase, locationId, monthStart(range.to), effectiveProductType, serviceCategory),
    lastYearDailyQuery,
    fetchInvoiceItems(supabase, locationId, range, effectiveProductType, serviceType, serviceCategory),
    fetchInvoiceItems(supabase, locationId, sameMtdLastYearRange, effectiveProductType, serviceType, serviceCategory),
    therapistNameForId(supabase, locationId, range, therapistId),
  ]);

  if (dailyResult.error) throw dailyResult.error;
  if (lastYearDailyResult.error) throw lastYearDailyResult.error;

  const therapistNameKey = normalizeName(therapistName);
  const itemRows = therapistNameKey
    ? rawItemRows.filter(row => normalizeName(row.practitioner) === therapistNameKey)
    : rawItemRows;
  const lastYearItemRows = therapistNameKey
    ? rawLastYearItemRows.filter(row => normalizeName(row.practitioner) === therapistNameKey)
    : rawLastYearItemRows;
  const useItemRows = Boolean(serviceType || therapistNameKey);
  const rows = useItemRows ? dailyRowsFromItems(itemRows) : (dailyResult.data || []) as DailyPerformanceRow[];
  const lastYearRows = useItemRows ? dailyRowsFromItems(lastYearItemRows) : (lastYearDailyResult.data || []) as DailyPerformanceRow[];
  const actualSales = rows.reduce((total, row) => total + numeric(row.revenue), 0);
  const actualSessions = rows.reduce((total, row) => total + numeric(row.sessions_sold), 0);
  const lastYearActualSales = lastYearRows.reduce((total, row) => total + numeric(row.revenue), 0);
  const lastYearActualSessions = lastYearRows.reduce((total, row) => total + numeric(row.sessions_sold), 0);
  const monthRevenueTarget = targetRows.reduce((total, row) => total + numeric(row.target_revenue), 0);
  const rawMonthSessionTarget = targetRows.reduce((total, row) => total + numeric(row.target_sessions), 0);
  const monthSessionTarget = effectiveProductType === 'product' ? 0 : rawMonthSessionTarget;
  const targetSales = proratedMonthTarget(monthRevenueTarget, range.to);
  const targetSessions = proratedMonthTarget(monthSessionTarget, range.to);

  return {
    date_range: range,
    product_type: productType,
    service_type: serviceType,
    service_category: serviceCategory,
    sales: {
      actual: round(actualSales),
      target: targetSales,
      month_target: round(monthRevenueTarget),
      target_achieved: percent(actualSales, targetSales),
      last_year_actual: round(lastYearActualSales),
      last_year_variance: percent(actualSales - lastYearActualSales, lastYearActualSales),
    },
    sales_trend: rows.map(row => ({ date: row.date, value: round(numeric(row.revenue)) })),
    sessions: {
      actual: round(actualSessions),
      target: targetSessions,
      month_target: round(monthSessionTarget),
      target_achieved: percent(actualSessions, targetSessions),
      last_year_actual: round(lastYearActualSessions),
      last_year_variance: percent(actualSessions - lastYearActualSessions, lastYearActualSessions),
    },
    sessions_trend: rows.map(row => ({ date: row.date, value: round(numeric(row.sessions_sold)) })),
    service_type_distribution: serviceTypeDistribution(itemRows),
    service_category_distribution: serviceCategoryDistribution(itemRows),
    client_sources_distribution: clientSourcesDistributionBySessions(itemRows),
    package_distribution: packageDistributionBySessions(itemRows),
    client_type_sessions_distribution: clientTypeSessionsDistribution(itemRows, range),
    new_client_sources_distribution: newClientSourcesDistribution(itemRows, range),
    appointment_density: [],
  };
}

function getPractitionerSpecialty(name: string): string {
  const lowerName = name.toLowerCase().trim();
  if (lowerName.includes('shalini') || lowerName.includes('rathnam')) {
    return 'Physiotherapy';
  }
  if (lowerName.includes('zahirah') || lowerName.includes('amran')) {
    return 'Sports Therapy';
  }
  if (lowerName.includes('eissya') || lowerName.includes('siti')) {
    return 'Physiotherapy';
  }
  if (lowerName.includes('nandhini krisnan')) {
    return 'Acupuncture';
  }
  if (lowerName.includes('s nandhini')) {
    return 'Acupuncture';
  }
  if (lowerName.includes('izzat')) {
    return 'Sports Therapy';
  }
  if (lowerName.includes('ishtimal')) {
    return 'Physiotherapy';
  }
  if (lowerName.includes('azman') || lowerName.includes('ariff')) {
    return 'Sports Therapy';
  }
  return 'Physiotherapy';
}
