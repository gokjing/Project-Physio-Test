import fs from 'node:fs/promises';
import path from 'node:path';
import { createAdminClient } from '../supabase/server';
import { parseFile } from '../import/parser';
import {
  AnalyticsAverages,
  AnalyticsDateRange,
  AnalyticsProductType,
  AnalyticsServiceType,
  DistributionMetric,
  PerformanceOverview,
} from '../../types/analytics';
import {
  getLastCalendarYearRange,
  getSameYTDLastYearRange,
  getYTDRange,
  monthStart,
  numeric,
  percent,
  round,
  safeDivide,
  sumTargetsForRange,
} from './helpers';

type SalesDailyRow = {
  date: string;
  revenue: unknown;
  sessions_sold: unknown;
};

export type InvoiceItemAnalyticsRow = {
  invoice_id: string | null;
  invoice_number: string;
  invoice_date?: string | null;
  patient_id: string;
  item_type: string;
  item_name: string;
  payments_applied: unknown;
  invoice_revenue: unknown;
  derived_quantity: unknown;
  analytics_category?: string | null;
  service_type?: string | null;
  service_category?: string | null;
  package_type?: string | null;
  sessions_sold: unknown;
  age_group: string | null;
  client_source_category?: string | null;
  referral_source: string | null;
};

type PatientAcquisitionRow = {
  id: string;
  patient_code: string | null;
  acquired_year: string | null;
};

type TargetRow = {
  target_month: string;
  target_revenue: unknown;
  target_sessions: unknown;
  product_type?: AnalyticsProductType | null;
  service_category?: string | null;
};

interface OverviewFilters {
  productType?: AnalyticsProductType;
  serviceType?: AnalyticsServiceType | null;
  serviceCategory?: string | null;
}

const INVOICE_ITEM_ANALYTICS_SELECT =
  'invoice_id,invoice_number,invoice_date,patient_id,item_type,item_name,payments_applied,invoice_revenue,derived_quantity,analytics_category,service_type,service_category,package_type,sessions_sold,age_group,client_source_category,referral_source';
const INVOICE_ITEM_ANALYTICS_COMPAT_SELECT =
  'invoice_id,invoice_number,invoice_date,patient_id,item_type,item_name,payments_applied,invoice_revenue,derived_quantity,analytics_category,service_category,sessions_sold,age_group,client_source_category,referral_source';
const INVOICE_ITEM_ANALYTICS_LEGACY_SELECT =
  'invoice_id,invoice_number,invoice_date,patient_id,item_type,item_name,payments_applied,invoice_revenue,derived_quantity,analytics_category,service_type,service_category,package_type,sessions_sold,age_group,referral_source';
const INVOICE_ITEM_ANALYTICS_LEGACY_COMPAT_SELECT =
  'invoice_id,invoice_number,invoice_date,patient_id,item_type,item_name,payments_applied,invoice_revenue,derived_quantity,analytics_category,service_category,sessions_sold,age_group,referral_source';
const TARGET_SELECT =
  'target_month,target_revenue,target_sessions,product_type,service_category';
const TARGET_COMPAT_SELECT =
  'target_month,target_revenue,target_sessions';
const ITEM_MAPPING_PREVIEW_FALLBACK = new Map<string, {
  analyticsCategory: AnalyticsProductType;
  serviceCategory: string | null;
  packageType: string;
}>([
  ['accupuncture', { analyticsCategory: 'service', serviceCategory: 'Acupuncture', packageType: 'Single session' }],
  ['acupuncture', { analyticsCategory: 'service', serviceCategory: 'Acupuncture', packageType: 'Single session' }],
  ['acupuncture threapy', { analyticsCategory: 'service', serviceCategory: 'Acupuncture', packageType: 'Single session' }],
  ['acupuncture therapy', { analyticsCategory: 'service', serviceCategory: 'Acupuncture', packageType: 'Single session' }],
  ['acupuncture 6 sessions', { analyticsCategory: 'service', serviceCategory: 'Acupuncture', packageType: '6ss package' }],
  ['acupuncture therapy (6 sessions)', { analyticsCategory: 'service', serviceCategory: 'Acupuncture', packageType: '6ss package' }],
  ['free promo', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: 'Free Promo' }],
  ['new standard package (12+1 session)', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '12ss package' }],
  ['new standard package (3 sessions)', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '3ss package' }],
  ['new standard package (6 sessions)', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '6ss package' }],
  ['pain management consultation', { analyticsCategory: 'service', serviceCategory: 'Consultation', packageType: 'Single session' }],
  ['physio (a) package', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '3ss package' }],
  ['pmi-ref-1', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: 'Free Promo' }],
  ['sports therapy package (3 session )', { analyticsCategory: 'service', serviceCategory: 'Sports Therapy', packageType: '3ss package' }],
  ['standard package (new) 12+1 session', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '12ss package' }],
  ['standart package (new) 12+1 session', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '12ss package' }],
  ['standard physio 6 sessions', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '6ss package' }],
  ['standard physiotherapy', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: 'Single session' }],
  ['stroke package (12 +1 session)', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '12ss package' }],
  ['theraband', { analyticsCategory: 'product', serviceCategory: null, packageType: '1 Theraband' }],
  ['therapy 10', { analyticsCategory: 'service', serviceCategory: 'Physiotherapy', packageType: '10ss package' }],
]);

function applySalesFilters(query: any, locationId: string, range: AnalyticsDateRange, filters: Required<OverviewFilters>) {
  let filtered = query
    .eq('dashboard_category', filters.productType)
    .gte('date', range.from)
    .lte('date', range.to);

  if (locationId && locationId !== 'all') {
    filtered = filtered.eq('location_id', locationId);
  }

  if (filters.productType === 'service' && filters.serviceCategory) {
    filtered = filtered.eq('service_category', filters.serviceCategory);
  }

  return filtered;
}

function applyItemFilters(query: any, locationId: string, range: AnalyticsDateRange, filters: Required<OverviewFilters>) {
  let filtered = query
    .gte('invoice_date', range.from)
    .lte('invoice_date', range.to);

  if (locationId && locationId !== 'all') {
    filtered = filtered.eq('location_id', locationId);
  }

  if (filters.productType !== 'overall') {
    filtered = filtered.eq('analytics_category', filters.productType);
  }

  if (filters.productType === 'service' && filters.serviceCategory) {
    filtered = filtered.eq('service_category', filters.serviceCategory);
  }

  return filtered;
}

async function fetchInvoiceItems(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  filters: Required<OverviewFilters>
) {
  const rows = filterRowsByServiceType(
    await fetchInvoiceItemsFromView(supabase, locationId, range, filters),
    filters.serviceType
  );

  if (rows.length > 0 || !filters.serviceCategory) {
    return rows;
  }

  const fallbackRows = filterRowsByServiceType(await fetchInvoiceItemsFromView(supabase, locationId, range, {
    productType: 'overall',
    serviceType: filters.serviceType,
    serviceCategory: null,
  }), filters.serviceType);

  return fallbackRows.filter(row =>
    analyticsCategoryForRow(row) === 'service'
    && serviceCategoryForRow(row) === filters.serviceCategory
  );
}

async function fetchInvoiceItemsFromView(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  filters: Required<OverviewFilters>
) {
  const withPackage = await applyItemFilters(
    supabase.from('mv_invoice_item_analytics').select(INVOICE_ITEM_ANALYTICS_SELECT),
    locationId,
    range,
    filters
  );

  if (!withPackage.error) {
    return hydratePackageTypesFromMapping(
      supabase,
      (withPackage.data || []) as InvoiceItemAnalyticsRow[]
    );
  }

  const withPackageMessage = String(withPackage.error.message || '');
  if (withPackageMessage.includes('client_source_category')) {
    return fetchInvoiceItemsFromLegacyView(supabase, locationId, range, filters);
  }

  if (!withPackageMessage.includes('package_type') && !withPackageMessage.includes('service_type')) {
    throw withPackage.error;
  }

  const withoutPackage = await applyItemFilters(
    supabase.from('mv_invoice_item_analytics').select(INVOICE_ITEM_ANALYTICS_COMPAT_SELECT),
    locationId,
    range,
    filters
  );

  if (withoutPackage.error) {
    if (String(withoutPackage.error.message || '').includes('client_source_category')) {
      return fetchInvoiceItemsFromLegacyView(supabase, locationId, range, filters);
    }

    throw withoutPackage.error;
  }

  return hydratePackageTypesFromMapping(
    supabase,
    (withoutPackage.data || []) as InvoiceItemAnalyticsRow[]
  );
}

async function fetchInvoiceItemsFromLegacyView(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  filters: Required<OverviewFilters>
) {
  const withPackage = await applyItemFilters(
    supabase.from('mv_invoice_item_analytics').select(INVOICE_ITEM_ANALYTICS_LEGACY_SELECT),
    locationId,
    range,
    filters
  );

  if (!withPackage.error) {
    return hydratePackageTypesFromMapping(
      supabase,
      (withPackage.data || []) as InvoiceItemAnalyticsRow[]
    );
  }

  const withPackageMessage = String(withPackage.error.message || '');
  if (!withPackageMessage.includes('package_type') && !withPackageMessage.includes('service_type')) {
    throw withPackage.error;
  }

  const withoutPackage = await applyItemFilters(
    supabase.from('mv_invoice_item_analytics').select(INVOICE_ITEM_ANALYTICS_LEGACY_COMPAT_SELECT),
    locationId,
    range,
    filters
  );

  if (withoutPackage.error) {
    throw withoutPackage.error;
  }

  return hydratePackageTypesFromMapping(
    supabase,
    (withoutPackage.data || []) as InvoiceItemAnalyticsRow[]
  );
}

export async function hydratePackageTypesFromMapping(
  supabase: ReturnType<typeof createAdminClient>,
  rows: InvoiceItemAnalyticsRow[]
) {
  const mappingResult = await supabase
    .from('invoice_item_category_mapping')
    .select('item_name,item_type,analytics_category,service_category,package_type');

  if (mappingResult.error) {
    return rows.map(row => hydrateItemFromPreviewFallback(row));
  }

  const mappingByNameAndType = new Map<string, Partial<InvoiceItemAnalyticsRow>>();
  const mappingByName = new Map<string, Partial<InvoiceItemAnalyticsRow>>();

  for (const mapping of mappingResult.data || []) {
    const nameKey = normalizeMappingKey(mapping.item_name);
    const mappedValues = {
      analytics_category: mapping.analytics_category,
      service_category: mapping.service_category,
      package_type: mapping.package_type,
    };
    mappingByName.set(nameKey, mappedValues);

    if (mapping.item_type) {
      mappingByNameAndType.set(`${nameKey}::${normalizeMappingKey(mapping.item_type)}`, mappedValues);
    }
  }

  return rows.map(row => {
    const mappedValues = mappingByNameAndType.get(`${normalizeMappingKey(row.item_name)}::${normalizeMappingKey(row.item_type)}`)
      || mappingByName.get(normalizeMappingKey(row.item_name));

    return hydrateItemFromPreviewFallback({
      ...row,
      ...mappedValues,
      analytics_category: mappedValues?.analytics_category || row.analytics_category || null,
      service_type: serviceTypeForRow({ ...row, ...mappedValues }),
      service_category: mappedValues?.service_category || row.service_category || null,
      package_type: mappedValues?.package_type || row.package_type || null,
    });
  });
}

function hydrateItemFromPreviewFallback(row: InvoiceItemAnalyticsRow): InvoiceItemAnalyticsRow {
  const fallback = ITEM_MAPPING_PREVIEW_FALLBACK.get(normalizeMappingKey(row.item_name));

  if (!fallback) {
    return {
      ...row,
      service_type: serviceTypeForRow(row),
    };
  }

  return {
    ...row,
    analytics_category: fallback.analyticsCategory,
    service_type: fallback.analyticsCategory === 'service' ? 'At Center' : null,
    service_category: fallback.serviceCategory,
    package_type: fallback.packageType,
  };
}

function serviceTypeForRow(row: Partial<InvoiceItemAnalyticsRow>) {
  if (row.service_type) return row.service_type;
  return row.analytics_category === 'service' ? 'At Center' : null;
}

function filterRowsByServiceType(rows: InvoiceItemAnalyticsRow[], serviceType: AnalyticsServiceType | null | undefined) {
  if (!serviceType) return rows;
  return rows.filter(row => serviceTypeForRow(row) === serviceType);
}

function normalizeMappingKey(value: string | null | undefined) {
  return String(value || '').trim().toLowerCase();
}

function averagesFromRows(rows: InvoiceItemAnalyticsRow[], dailyRows: SalesDailyRow[]): AnalyticsAverages {
  const clients = new Set(rows.map(row => row.patient_id));
  const purchases = new Set(rows.map(row => row.invoice_id || row.invoice_number));
  const revenue = dailyRows.reduce((total, row) => total + numeric(row.revenue), 0);
  const sessions = dailyRows.reduce((total, row) => total + numeric(row.sessions_sold), 0);

  return {
    price_per_session: round(safeDivide(revenue, sessions)),
    sessions_per_client: round(safeDivide(sessions, clients.size)),
    spending_per_client: round(safeDivide(revenue, clients.size)),
    purchases_per_client: round(safeDivide(purchases.size, clients.size)),
  };
}

function monthlyMetrics(rows: SalesDailyRow[], targets: TargetRow[], productType: AnalyticsProductType) {
  const grouped = new Map<string, { revenue: number; sessions_sold: number }>();
  const targetByMonth = new Map<string, { target_revenue: number; target_sessions: number }>();

  for (const row of rows) {
    const month = row.date.slice(0, 7);
    const current = grouped.get(month) || { revenue: 0, sessions_sold: 0 };
    current.revenue += numeric(row.revenue);
    current.sessions_sold += numeric(row.sessions_sold);
    grouped.set(month, current);
  }

  for (const target of targets) {
    targetByMonth.set(target.target_month.slice(0, 7), {
      target_revenue: numeric(target.target_revenue),
      target_sessions: productType === 'product' ? 0 : numeric(target.target_sessions),
    });
  }

  return [...new Set([...grouped.keys(), ...targetByMonth.keys()])]
    .sort((a, b) => a.localeCompare(b))
    .map(month => {
      const value = grouped.get(month) || { revenue: 0, sessions_sold: 0 };
      const target = targetByMonth.get(month) || { target_revenue: 0, target_sessions: 0 };

      return {
        month,
        revenue: round(value.revenue),
        target_revenue: round(target.target_revenue),
        revenue_target_achieved: percent(value.revenue, target.target_revenue),
        sessions_sold: round(value.sessions_sold),
        target_sessions: round(target.target_sessions),
        sessions_target_achieved: percent(value.sessions_sold, target.target_sessions),
      };
    });
}

async function fetchTargets(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  filters: Required<OverviewFilters>
) {
  let queryWithDimensions = supabase
    .from('monthly_targets')
    .select(TARGET_SELECT)
    .gte('target_month', monthStart(range.from))
    .lte('target_month', monthStart(range.to));

  if (locationId && locationId !== 'all') {
    queryWithDimensions = queryWithDimensions.eq('location_id', locationId);
  }

  const withDimensions = await queryWithDimensions;

  if (!withDimensions.error) {
    return filterTargetRows((withDimensions.data || []) as TargetRow[], filters);
  }

  const message = String(withDimensions.error.message || '');
  if (!message.includes('product_type') && !message.includes('service_category')) {
    throw withDimensions.error;
  }

  let queryWithoutDimensions = supabase
    .from('monthly_targets')
    .select(TARGET_COMPAT_SELECT)
    .gte('target_month', monthStart(range.from))
    .lte('target_month', monthStart(range.to));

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

  return filterTargetRows(legacyPhysiotherapyTargets, filters);
}

function filterTargetRows(rows: TargetRow[], filters: Required<OverviewFilters>) {
  return rows.filter(row => {
    const productType = row.product_type || 'service';
    const serviceCategory = row.service_category || null;

    if (filters.productType === 'overall') {
      return productType === 'service' || productType === 'product';
    }

    if (filters.productType === 'product') {
      return productType === 'product';
    }

    if (productType !== 'service') {
      return false;
    }

    if (!filters.serviceCategory) {
      return true;
    }

    return serviceCategory === filters.serviceCategory;
  });
}

function packageDistribution(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { value: number; revenue: number }>();

  for (const row of rows) {
    const packageType = packageTypeForRow(row);
    if (!packageType) continue;

    const sessionsSold = numeric(row.sessions_sold);
    if (sessionsSold <= 0) continue;

    const current = grouped.get(packageType) || { value: 0, revenue: 0 };
    current.value += sessionsSold;
    current.revenue += numeric(row.payments_applied);
    grouped.set(packageType, current);
  }

  return [...grouped.entries()]
    .sort(([, a], [, b]) => b.value - a.value)
    .map(([label, value]) => ({ label, value: round(value.value), revenue: round(value.revenue) }));
}

function serviceTypeDistribution(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { value: number; revenue: number }>();

  for (const row of rows) {
    if (analyticsCategoryForRow(row) !== 'service') continue;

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
    if (analyticsCategoryForRow(row) !== 'service') continue;

    const sessionsSold = numeric(row.sessions_sold);
    if (sessionsSold <= 0) continue;

    const label = serviceCategoryForRow(row) || 'Unassigned';
    const current = grouped.get(label) || { value: 0, revenue: 0 };
    current.value += sessionsSold;
    current.revenue += numeric(row.payments_applied);
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .sort(([, a], [, b]) => b.value - a.value)
    .map(([label, val]) => ({ label, value: round(val.value), revenue: round(val.revenue) }));
}

export function packageTypeForRow(row: InvoiceItemAnalyticsRow) {
  return row.package_type
    || ITEM_MAPPING_PREVIEW_FALLBACK.get(normalizeMappingKey(row.item_name))?.packageType
    || packageTypeFromSessions(row.sessions_sold);
}

function serviceCategoryForRow(row: InvoiceItemAnalyticsRow) {
  return row.service_category
    || ITEM_MAPPING_PREVIEW_FALLBACK.get(normalizeMappingKey(row.item_name))?.serviceCategory
    || null;
}

function analyticsCategoryForRow(row: InvoiceItemAnalyticsRow) {
  return row.analytics_category
    || ITEM_MAPPING_PREVIEW_FALLBACK.get(normalizeMappingKey(row.item_name))?.analyticsCategory
    || null;
}

function dailyRowsFromItems(rows: InvoiceItemAnalyticsRow[]): SalesDailyRow[] {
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
      revenue: value.revenue,
      sessions_sold: value.sessions_sold,
    }));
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

function customerProfile(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { value: number; revenue: number }>();

  for (const row of rows) {
    const sessionsSold = numeric(row.sessions_sold);
    if (sessionsSold <= 0) continue;

    const ageGroup = row.age_group || 'Unknown';
    const current = grouped.get(ageGroup) || { value: 0, revenue: 0 };
    current.value += sessionsSold;
    current.revenue += numeric(row.payments_applied);
    grouped.set(ageGroup, current);
  }

  const sortOrder = ['0-29', '30-59', '60-74', '75+', 'Unknown'];

  return [...grouped.entries()]
    .sort(([a], [b]) => sortOrder.indexOf(a) - sortOrder.indexOf(b))
    .map(([label, val]) => ({ label, value: round(val.value), revenue: round(val.revenue) }));
}

function customerLoyalty(rows: InvoiceItemAnalyticsRow[], acquisitionRows: PatientAcquisitionRow[]): DistributionMetric[] {
  const acquiredYearByPatient = new Map<string, string>();
  const grouped = new Map<string, { value: number; revenue: number }>();

  for (const row of acquisitionRows) {
    if (row.id && row.acquired_year) {
      acquiredYearByPatient.set(row.id, row.acquired_year);
    }
  }

  for (const row of rows) {
    const sessionsSold = numeric(row.sessions_sold);
    if (sessionsSold <= 0) continue;

    const cohort = acquiredYearByPatient.get(row.patient_id) || 'Unknown';
    const current = grouped.get(cohort) || { value: 0, revenue: 0 };
    current.value += sessionsSold;
    current.revenue += numeric(row.payments_applied);
    grouped.set(cohort, current);
  }

  return [...grouped.entries()]
    .sort(([a], [b]) => {
      if (a === 'Unknown') return 1;
      if (b === 'Unknown') return -1;
      return Number(b) - Number(a);
    })
    .map(([label, val]) => ({ label, value: round(val.value), revenue: round(val.revenue) }));
}

async function fetchPatientAcquisitions(supabase: ReturnType<typeof createAdminClient>, locationId: string): Promise<PatientAcquisitionRow[]> {
  const csvAcquiredYearByCode = await loadCsvAcquiredYearByPatientCode();
  
  let queryWithAcquiredAt = supabase
    .from('patients')
    .select('id,patient_code,patient_acquired_at')
    .limit(10000);

  if (locationId && locationId !== 'all') {
    queryWithAcquiredAt = queryWithAcquiredAt.eq('location_id', locationId);
  }

  const withAcquiredAt = await queryWithAcquiredAt;

  if (!withAcquiredAt.error) {
    return (withAcquiredAt.data || []).map((row: any) => ({
      id: row.id,
      patient_code: row.patient_code,
      acquired_year: yearFromIso(row.patient_acquired_at) || csvAcquiredYearByCode.get(row.patient_code) || null,
    }));
  }

  if (!String(withAcquiredAt.error.message || '').includes('patient_acquired_at')) {
    throw withAcquiredAt.error;
  }

  let queryWithoutAcquiredAt = supabase
    .from('patients')
    .select('id,patient_code')
    .limit(10000);

  if (locationId && locationId !== 'all') {
    queryWithoutAcquiredAt = queryWithoutAcquiredAt.eq('location_id', locationId);
  }

  const withoutAcquiredAt = await queryWithoutAcquiredAt;

  if (withoutAcquiredAt.error) {
    throw withoutAcquiredAt.error;
  }

  return (withoutAcquiredAt.data || []).map((row: any) => ({
    id: row.id,
    patient_code: row.patient_code,
    acquired_year: csvAcquiredYearByCode.get(row.patient_code) || null,
  }));
}

async function loadCsvAcquiredYearByPatientCode() {
  const acquiredYearByCode = new Map<string, string>();
  const sourcePath = path.resolve(
    'source_data/historical_data/Patients-MedicalMet-18052026081228-From01012023-To30042026.csv',
  );

  try {
    const sourceBuffer = await fs.readFile(sourcePath);
    const { rows } = parseFile(sourceBuffer, path.basename(sourcePath));

    for (const row of rows) {
      const patientCode = row['Patient ID'];
      const acquiredYear = yearFromErpDate(row['Created At']);
      if (patientCode && acquiredYear) {
        acquiredYearByCode.set(patientCode, acquiredYear);
      }
    }
  } catch {
    return acquiredYearByCode;
  }

  return acquiredYearByCode;
}

function yearFromIso(value: string | null | undefined) {
  const match = String(value || '').match(/^(\d{4})/);
  return match?.[1] || null;
}

function yearFromErpDate(value: string | null | undefined) {
  const match = String(value || '').trim().match(/^\d{1,2}\/\d{1,2}\/(\d{4})/);
  return match?.[1] || null;
}

function referralSources(rows: InvoiceItemAnalyticsRow[]): DistributionMetric[] {
  const grouped = new Map<string, { value: number; revenue: number }>();

  for (const row of rows) {
    const sessionsSold = numeric(row.sessions_sold);
    if (sessionsSold <= 0) continue;

    const label = clientSourceCategoryLabel(row.client_source_category);
    const current = grouped.get(label) || { value: 0, revenue: 0 };
    current.value += sessionsSold;
    current.revenue += numeric(row.payments_applied);
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .sort(([, a], [, b]) => b.value - a.value)
    .map(([label, val]) => ({ label, value: round(val.value), revenue: round(val.revenue) }));
}

export function clientSourceCategoryLabel(value: string | null | undefined) {
  const normalized = String(value || '').trim().toLowerCase();
  const labels: Record<string, string> = {
    referral: 'Referrals',
    Referral: 'Referrals',
    walk_in: 'Walk-in',
    'walk-in': 'Walk-In',
    'Walk-In': 'Walk-In',
    marketing: 'Marketing',
    Marketing: 'Marketing',
    social_media: 'Social Media',
    'social media': 'Social Media',
    'Social Media': 'Social Media',
    patients: 'Patient Referral',
    Patients: 'Patient Referral',
    'patient referral': 'Patient Referral',
    'patient_referral': 'Patient Referral',
    other: 'Other',
    Other: 'Other',
  };

  return labels[normalized] || 'Other';
}

export async function getPerformanceOverview(
  locationId: string,
  selectedRange: AnalyticsDateRange,
  filters: OverviewFilters = {}
): Promise<PerformanceOverview> {
  const supabase = createAdminClient();
  const normalizedFilters = {
    productType: filters.productType || 'overall',
    serviceType: filters.productType === 'product' ? null : filters.serviceType || null,
    serviceCategory: filters.serviceCategory || null,
  };
  const effectiveFilters = {
    ...normalizedFilters,
    productType: normalizedFilters.serviceType && normalizedFilters.productType === 'overall'
      ? 'service' as const
      : normalizedFilters.productType,
  };
  const ytdRange = getYTDRange(selectedRange.to);
  const sameYtdLastYearRange = getSameYTDLastYearRange(selectedRange.to);
  const lastFyRange = getLastCalendarYearRange(selectedRange.to);
  const fullYearRange = {
    from: `${ytdRange.from.slice(0, 4)}-01-01`,
    to: `${ytdRange.from.slice(0, 4)}-12-31`,
  };

  const [dailyResult, sameYtdLastYearDailyResult, lastFyDailyResult, ytdItems, sameYtdLastYearItems, lastFyItems, targetRows] = await Promise.all([
    applySalesFilters(
      supabase.from('mv_sales_sessions_daily').select('date,revenue,sessions_sold'),
      locationId,
      ytdRange,
      effectiveFilters
    ),
    applySalesFilters(
      supabase.from('mv_sales_sessions_daily').select('date,revenue,sessions_sold'),
      locationId,
      sameYtdLastYearRange,
      effectiveFilters
    ),
    applySalesFilters(
      supabase.from('mv_sales_sessions_daily').select('date,revenue,sessions_sold'),
      locationId,
      lastFyRange,
      effectiveFilters
    ),
    fetchInvoiceItems(
      supabase,
      locationId,
      ytdRange,
      effectiveFilters
    ),
    fetchInvoiceItems(
      supabase,
      locationId,
      sameYtdLastYearRange,
      effectiveFilters
    ),
    fetchInvoiceItems(
      supabase,
      locationId,
      lastFyRange,
      effectiveFilters
    ),
    fetchTargets(
      supabase,
      locationId,
      fullYearRange,
      effectiveFilters
    ),
  ]);

  for (const result of [dailyResult, sameYtdLastYearDailyResult, lastFyDailyResult]) {
    if (result.error) {
      throw result.error;
    }
  }

  const useInvoiceItemDailyRows = Boolean(effectiveFilters.serviceType);
  const dailyRows = ytdItems.length > 0 || useInvoiceItemDailyRows
    ? dailyRowsFromItems(ytdItems)
    : (dailyResult.data || []) as SalesDailyRow[];
  const lastFyDailyRows = lastFyItems.length > 0 || useInvoiceItemDailyRows
    ? dailyRowsFromItems(lastFyItems)
    : (lastFyDailyResult.data || []) as SalesDailyRow[];
  const sameYtdLastYearDailyRows = sameYtdLastYearItems.length > 0 || useInvoiceItemDailyRows
    ? dailyRowsFromItems(sameYtdLastYearItems)
    : (sameYtdLastYearDailyResult.data || []) as SalesDailyRow[];
  const acquisitionRows = await fetchPatientAcquisitions(supabase, locationId);

  const ytdTargetRows = targetRows.filter(row => row.target_month <= monthStart(ytdRange.to));
  const targets = sumTargetsForRange(ytdTargetRows, ytdRange);

  const fullYearTargets = targetRows.reduce((result, target) => {
    result.revenue += numeric(target.target_revenue);
    result.sessions += numeric(target.target_sessions);
    return result;
  }, { revenue: 0, sessions: 0 });
  const fullYearTargetSessions = effectiveFilters.productType === 'product' ? 0 : fullYearTargets.sessions;

  const revenue = dailyRows.reduce((total, row) => total + numeric(row.revenue), 0);
  const sessions = dailyRows.reduce((total, row) => total + numeric(row.sessions_sold), 0);
  const lastYearRevenue = sameYtdLastYearDailyRows.reduce((total, row) => total + numeric(row.revenue), 0);
  const lastYearSessions = sameYtdLastYearDailyRows.reduce((total, row) => total + numeric(row.sessions_sold), 0);
  const sessionTarget = effectiveFilters.productType === 'product' ? 0 : targets.sessions;

  return {
    date_range: ytdRange,
    product_type: normalizedFilters.productType,
    service_type: normalizedFilters.serviceType,
    service_category: normalizedFilters.serviceCategory,
    revenue: {
      actual: round(revenue),
      target: round(targets.revenue),
      target_achieved: percent(revenue, targets.revenue),
      last_year_actual: round(lastYearRevenue),
      last_year_variance: percent(revenue - lastYearRevenue, lastYearRevenue),
      year_target: round(fullYearTargets.revenue),
      year_target_achieved: percent(revenue, fullYearTargets.revenue),
    },
    sessions: {
      actual: round(sessions),
      target: round(sessionTarget),
      target_achieved: percent(sessions, sessionTarget),
      last_year_actual: round(lastYearSessions),
      last_year_variance: percent(sessions - lastYearSessions, lastYearSessions),
      year_target: round(fullYearTargetSessions),
      year_target_achieved: percent(sessions, fullYearTargetSessions),
    },
    ytd_averages: averagesFromRows(ytdItems, dailyRows),
    last_fy_benchmark_averages: averagesFromRows(lastFyItems, lastFyDailyRows),
    monthly_performance: monthlyMetrics(dailyRows, targetRows, effectiveFilters.productType)
      .filter(row => row.month <= selectedRange.to.slice(0, 7)),
    service_type_distribution: serviceTypeDistribution(ytdItems),
    service_category_distribution: serviceCategoryDistribution(ytdItems),
    package_distribution: {
      last_fy: packageDistribution(lastFyItems),
      ytd: packageDistribution(ytdItems),
    },
    customer_profile: {
      last_fy: customerProfile(lastFyItems),
      ytd: customerProfile(ytdItems),
    },
    customer_loyalty: customerLoyalty(ytdItems, acquisitionRows),
    referral_sources: referralSources(ytdItems),
  };
}
