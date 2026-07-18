import { createAdminClient } from '../supabase/server';
import {
  AnalyticsDateRange,
  InsightHeatmap,
  InsightMetricRow,
  InsightStackedSeries,
  PerformanceInsights,
} from '../../types/analytics';
import { numeric, round, safeDivide } from './helpers';

type InsightFilters = {
  sourceCategory?: string | null;
  sourceDetail?: string | null;
  serviceCategory?: string | null;
};

type InsightAnalyticsRow = {
  invoice_date: string | null;
  location_id: string;
  location: string | null;
  patient_id: string | null;
  payments_applied: unknown;
  sessions_sold: unknown;
  service_type?: string | null;
  service_category: string | null;
  age_group: string | null;
  gender?: string | null;
  client_source_category?: string | null;
  client_source_label?: string | null;
  client_source_detail?: string | null;
  year_acquired?: number | null;
};

type MetricAccumulator = {
  revenue: number;
  sessions: number;
  clients: Set<string>;
};

const INSIGHT_SELECT =
  'invoice_date,location_id,location,patient_id,payments_applied,sessions_sold,service_category,age_group,gender,client_source_category,client_source_label,client_source_detail,year_acquired';

const SOURCE_CATEGORY_LABELS: Record<string, string> = {
  'social media': 'Social Media',
  social_media: 'Social Media',
  'Social Media': 'Social Media',
  'walk-in': 'Walk-In',
  walk_in: 'Walk-in',
  'Walk-In': 'Walk-In',
  referral: 'Referrals',
  Referral: 'Referrals',
  marketing: 'Marketing',
  Marketing: 'Marketing',
  'patient referral': 'Patient Referral',
  'Patient Referral': 'Patient Referral',
  patients: 'Patient Referral',
  Patients: 'Patient Referral',
  other: 'Other',
  Other: 'Other',
};

const SERVICE_CATEGORY_ORDER = [
  'Physiotherapy',
  'Acupuncture',
  'Consultation',
  'Sports Therapy',
  'MSK Rehab',
  'Cardiac Rehab',
  'Neuro Rehab',
  'Stroke Rehab',
  'Home Physio',
  'Unassigned',
];

const AGE_GROUP_ORDER = ['0-29', '30-59', '60-74', '75+', 'Unknown'];

const SOURCE_CATEGORY_ORDER = ['Referrals', 'Walk-In', 'Marketing', 'Social Media', 'Patients', 'Other'];

export async function getPerformanceInsights(
  locationId: string,
  range: AnalyticsDateRange,
  filters: InsightFilters = {}
): Promise<PerformanceInsights> {
  const supabase = createAdminClient();
  const baseRows = await fetchInsightRows(
    supabase,
    locationId,
    range,
    filters.serviceCategory || null
  );
  const sourceCategory = filters.sourceCategory || null;
  const sourceDetail = filters.sourceDetail || null;
  const rows = baseRows.filter(row => {
    if (sourceCategory && sourceCategoryValue(row) !== sourceCategory) return false;
    if (sourceDetail && sourceDetailLabel(row) !== sourceDetail) return false;
    return true;
  });

  const sourceCategoryRows = metricRows(groupRows(baseRows, row => sourceCategoryLabel(row.client_source_category)));
  const sourceDetailsBase = sourceCategory
    ? baseRows.filter(row => sourceCategoryValue(row) === sourceCategory)
    : baseRows;

  const sourceCategories = sourceCategoryRows.map(row => ({
    label: row.label,
    value: sourceCategoryValueFromLabel(row.label),
  }));
  const sourceDetails = metricRows(groupRows(sourceDetailsBase, sourceDetailLabel)).map(row => ({
    label: row.label,
    value: row.label,
  }));
  const serviceCategoryOptions = metricRows(groupRows(baseRows, serviceCategoryLabel)).map(row => ({
    label: row.label,
    value: row.label,
  }));

  const totals = totalsForRows(rows);
  const locationPerformance = metricRows(groupRows(rows, row => row.location || 'Unassigned'));
  const ageGroupPerformance = metricRows(groupRows(rows, row => row.age_group || 'Unknown'), AGE_GROUP_ORDER);
  const servicePerformance = metricRows(groupRows(rows, serviceCategoryLabel));
  const targetYear = new Date(range.to).getFullYear() || 2026;

  return {
    date_range: range,
    filters: {
      location_id: locationId,
      source_category: sourceCategory,
      source_detail: sourceDetail,
      service_category: filters.serviceCategory || null,
    },
    filter_options: {
      source_categories: [{ label: 'All source categories', value: '' }, ...sourceCategories],
      source_details: [{ label: 'All source details', value: '' }, ...sourceDetails],
      service_categories: [{ label: 'All service categories', value: '' }, ...serviceCategoryOptions],
    },
    kpis: {
      revenue: round(totals.revenue),
      sessions: round(totals.sessions),
      clients: totals.clients.size,
      avg_revenue_per_session: round(safeDivide(totals.revenue, totals.sessions)),
      avg_spend_per_client: round(safeDivide(totals.revenue, totals.clients.size)),
      avg_sessions_per_client: round(safeDivide(totals.sessions, totals.clients.size), 2),
      top_source_category: topLabel(metricRows(groupRows(rows, row => sourceCategoryLabel(row.client_source_category)))),
      top_service_category: topLabel(servicePerformance),
      highest_spending_age_group: topAverageLabel(ageGroupPerformance),
      highest_spending_location: topAverageLabel(locationPerformance),
    },
    sales_by_service: stackedByPeriod(rows, 'revenue'),
    volume_by_service: stackedByPeriod(rows, 'sessions'),
    client_type_distribution: clientTypeDistribution(rows, targetYear),
    client_type_spending_trend: clientTypeSpendingTrend(rows, targetYear),
    client_type_spending_distribution: clientTypeSpendingDistribution(rows, targetYear),
    client_type_by_source_category: clientTypeBySourceCategory(rows, targetYear),
    revenue_by_location_trend: revenueByLocationTrend(rows),
    source_category_distribution: metricRows(groupRows(rows, row => sourceCategoryLabel(row.client_source_category))),
    source_detail_distribution: metricRows(groupRows(rows, sourceDetailLabel)),
    service_category_performance: servicePerformance,
    location_performance: locationPerformance,
    age_group_performance: ageGroupPerformance,
    location_age_heatmap: heatmap(rows, row => row.location || 'Unassigned', row => row.age_group || 'Unknown', AGE_GROUP_ORDER),
    location_source_heatmap: heatmap(rows, row => row.location || 'Unassigned', row => sourceCategoryLabel(row.client_source_category), SOURCE_CATEGORY_ORDER),
    location_service_heatmap: heatmap(rows, row => row.location || 'Unassigned', serviceCategoryLabel, SERVICE_CATEGORY_ORDER),
    age_source_heatmap: heatmap(rows, row => row.age_group || 'Unknown', row => sourceCategoryLabel(row.client_source_category), SOURCE_CATEGORY_ORDER),
    age_service_heatmap: heatmap(rows, row => row.age_group || 'Unknown', serviceCategoryLabel, SERVICE_CATEGORY_ORDER),
    service_source_heatmap: heatmap(rows, row => sourceCategoryLabel(row.client_source_category), serviceCategoryLabel, SERVICE_CATEGORY_ORDER),
    service_mix_by_location: stackedByLocation(rows),
    source_quality: metricRows(groupRows(rows, sourceDetailLabel)).slice(0, 16).map(row => ({
      label: row.label,
      source_category: sourceCategoryLabel(rows.find(sourceRow => sourceDetailLabel(sourceRow) === row.label)?.client_source_category),
      revenue: row.revenue,
      sessions: row.sessions,
      clients: row.clients,
      avg_spend_per_client: row.avg_spend_per_client,
    })),
    segment_rows: segmentRows(rows),
  };
}

async function fetchInsightRows(
  supabase: ReturnType<typeof createAdminClient>,
  locationId: string,
  range: AnalyticsDateRange,
  serviceCategory: string | null
) {
  const pageSize = 1000;
  const rows: InsightAnalyticsRow[] = [];

  for (let start = 0; start < 50000; start += pageSize) {
    let query = supabase
      .from('mv_invoice_item_analytics')
      .select(INSIGHT_SELECT)
      .eq('analytics_category', 'service')
      .gte('invoice_date', range.from)
      .lte('invoice_date', range.to)
      .order('invoice_date', { ascending: true })
      .range(start, start + pageSize - 1);

    if (locationId && locationId !== 'all') {
      query = query.eq('location_id', locationId);
    }

    if (serviceCategory) {
      query = query.eq('service_category', serviceCategory);
    }

    const result = await query;
    if (result.error) throw result.error;

    const batch = (result.data || []) as InsightAnalyticsRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }

  return rows;
}

function groupRows(rows: InsightAnalyticsRow[], labelForRow: (row: InsightAnalyticsRow) => string) {
  const grouped = new Map<string, MetricAccumulator>();
  for (const row of rows) {
    const label = labelForRow(row);
    addMetric(grouped, label, row);
  }
  return grouped;
}

function addMetric(grouped: Map<string, MetricAccumulator>, label: string, row: InsightAnalyticsRow) {
  const current = grouped.get(label) || { revenue: 0, sessions: 0, clients: new Set<string>() };
  current.revenue += numeric(row.payments_applied);
  current.sessions += numeric(row.sessions_sold);
  if (row.patient_id) {
    current.clients.add(row.patient_id);
  }
  grouped.set(label, current);
}

function metricRows(grouped: Map<string, MetricAccumulator>, preferredOrder?: string[]): InsightMetricRow[] {
  const rows = [...grouped.entries()].map(([label, value]) => metricRow(label, value));

  if (preferredOrder) {
    return rows.sort((a, b) => {
      const aIndex = preferredOrder.indexOf(a.label);
      const bIndex = preferredOrder.indexOf(b.label);
      if (aIndex !== -1 || bIndex !== -1) {
        return (aIndex === -1 ? 999 : aIndex) - (bIndex === -1 ? 999 : bIndex);
      }
      return b.revenue - a.revenue;
    });
  }

  return rows.sort((a, b) => b.revenue - a.revenue);
}

function metricRow(label: string, value: MetricAccumulator): InsightMetricRow {
  return {
    label,
    revenue: round(value.revenue),
    sessions: round(value.sessions),
    clients: value.clients.size,
    avg_spend_per_client: round(safeDivide(value.revenue, value.clients.size)),
    revenue_per_session: round(safeDivide(value.revenue, value.sessions)),
    sessions_per_client: round(safeDivide(value.sessions, value.clients.size), 2),
  };
}

function totalsForRows(rows: InsightAnalyticsRow[]) {
  return rows.reduce<MetricAccumulator>((total, row) => {
    total.revenue += numeric(row.payments_applied);
    total.sessions += numeric(row.sessions_sold);
    if (row.patient_id) total.clients.add(row.patient_id);
    return total;
  }, { revenue: 0, sessions: 0, clients: new Set<string>() });
}

function stackedByPeriod(rows: InsightAnalyticsRow[], metric: 'revenue' | 'sessions'): InsightStackedSeries {
  const dayCount = dateSpanDays(rows);
  const periodForRow = (row: InsightAnalyticsRow) => {
    const date = String(row.invoice_date || '').slice(0, 10);
    return dayCount > 92 ? date.slice(0, 7) : date;
  };
  return stacked(rows, periodForRow, serviceCategoryLabel, metric, SERVICE_CATEGORY_ORDER);
}

function stackedByLocation(rows: InsightAnalyticsRow[]): InsightStackedSeries {
  return stacked(rows, row => row.location || 'Unassigned', serviceCategoryLabel, 'revenue', SERVICE_CATEGORY_ORDER);
}

function revenueByLocationTrend(rows: InsightAnalyticsRow[]): InsightStackedSeries {
  const dayCount = dateSpanDays(rows);
  const periodForRow = (row: InsightAnalyticsRow) => {
    const date = String(row.invoice_date || '').slice(0, 10);
    return dayCount > 92 ? date.slice(0, 7) : date;
  };
  return stacked(rows, periodForRow, row => row.location || 'Unassigned', 'revenue');
}

function stacked(
  rows: InsightAnalyticsRow[],
  labelForRow: (row: InsightAnalyticsRow) => string,
  seriesForRow: (row: InsightAnalyticsRow) => string,
  metric: 'revenue' | 'sessions',
  preferredOrder?: string[]
): InsightStackedSeries {
  const labels = [...new Set(rows.map(labelForRow).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const seriesLabels = [...new Set(rows.map(seriesForRow).filter(Boolean))].sort((a, b) => {
    if (!preferredOrder) return a.localeCompare(b);
    const aIndex = preferredOrder.indexOf(a);
    const bIndex = preferredOrder.indexOf(b);
    return (aIndex === -1 ? 999 : aIndex) - (bIndex === -1 ? 999 : bIndex);
  });

  const grouped = new Map<string, number>();
  for (const row of rows) {
    const key = `${labelForRow(row)}|||${seriesForRow(row)}`;
    const value = metric === 'revenue' ? numeric(row.payments_applied) : numeric(row.sessions_sold);
    grouped.set(key, (grouped.get(key) || 0) + value);
  }

  return {
    labels,
    series: seriesLabels.map(label => ({
      label,
      values: labels.map(axisLabel => round(grouped.get(`${axisLabel}|||${label}`) || 0)),
    })),
  };
}

function heatmap(
  rows: InsightAnalyticsRow[],
  rowLabel: (row: InsightAnalyticsRow) => string,
  columnLabel: (row: InsightAnalyticsRow) => string,
  preferredColumns?: string[]
): InsightHeatmap {
  const rowLabels = [...new Set(rows.map(rowLabel).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const columnLabels = [...new Set(rows.map(columnLabel).filter(Boolean))].sort((a, b) => {
    if (!preferredColumns) return a.localeCompare(b);
    const aIndex = preferredColumns.indexOf(a);
    const bIndex = preferredColumns.indexOf(b);
    return (aIndex === -1 ? 999 : aIndex) - (bIndex === -1 ? 999 : bIndex);
  });
  const grouped = new Map<string, MetricAccumulator>();

  for (const row of rows) {
    addMetric(grouped, `${rowLabel(row)}|||${columnLabel(row)}`, row);
  }

  return {
    rows: rowLabels,
    columns: columnLabels,
    cells: [...grouped.entries()].map(([key, value]) => {
      const [row, column] = key.split('|||');
      const metric = metricRow(`${row} ${column}`, value);
      return {
        row,
        column,
        revenue: metric.revenue,
        sessions: metric.sessions,
        clients: metric.clients,
        avg_spend_per_client: metric.avg_spend_per_client,
      };
    }),
  };
}

function segmentRows(rows: InsightAnalyticsRow[]) {
  const grouped = new Map<string, MetricAccumulator>();
  for (const row of rows) {
    const parts = [
      sourceCategoryLabel(row.client_source_category),
      sourceDetailLabel(row),
      row.location || 'Unassigned',
      serviceCategoryLabel(row),
      row.age_group || 'Unknown',
    ];
    addMetric(grouped, parts.join('|||'), row);
  }

  return [...grouped.entries()]
    .map(([key, value]) => {
      const [source_category, source_detail, location, service_category, age_group] = key.split('|||');
      return {
        ...metricRow(key, value),
        source_category,
        source_detail,
        location,
        service_category,
        age_group,
      };
    })
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 80);
}

function serviceCategoryLabel(row: InsightAnalyticsRow) {
  return row.service_category || 'Unassigned';
}

function sourceCategoryValue(row: InsightAnalyticsRow) {
  const normalized = String(row.client_source_category || '').trim().toLowerCase();
  return normalized || 'other';
}

function sourceCategoryValueFromLabel(label: string) {
  const match = Object.entries(SOURCE_CATEGORY_LABELS).find(([, value]) => value === label);
  return match?.[0] || label.trim().toLowerCase();
}

function sourceCategoryLabel(value: string | null | undefined) {
  const normalized = String(value || '').trim().toLowerCase();
  return SOURCE_CATEGORY_LABELS[normalized] || 'Other';
}

function sourceDetailLabel(row: InsightAnalyticsRow) {
  return String(row.client_source_detail || '').trim() || 'Unassigned';
}

function topLabel(rows: InsightMetricRow[]) {
  return rows.find(row => row.revenue > 0 || row.sessions > 0)?.label || 'No data';
}

function topAverageLabel(rows: InsightMetricRow[]) {
  return [...rows].sort((a, b) => b.avg_spend_per_client - a.avg_spend_per_client)
    .find(row => row.avg_spend_per_client > 0)?.label || 'No data';
}

function dateSpanDays(rows: InsightAnalyticsRow[]) {
  const dates = rows
    .map(row => String(row.invoice_date || '').slice(0, 10))
    .filter(Boolean)
    .sort();
  if (dates.length < 2) return 0;
  const first = new Date(`${dates[0]}T00:00:00`);
  const last = new Date(`${dates[dates.length - 1]}T00:00:00`);
  return Math.max(0, Math.round((last.getTime() - first.getTime()) / 86400000));
}

function clientTypeDistribution(rows: InsightAnalyticsRow[], targetYear: number): InsightStackedSeries {
  const dayCount = dateSpanDays(rows);
  const periodForRow = (row: InsightAnalyticsRow) => {
    const date = String(row.invoice_date || '').slice(0, 10);
    return dayCount > 92 ? date.slice(0, 7) : date;
  };

  const labels = [...new Set(rows.map(periodForRow).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const seriesLabels = ['New', 'Existing'];

  const periodClientMap = new Map<string, Set<string>>();

  for (const row of rows) {
    if (!row.patient_id) continue;
    const period = periodForRow(row);
    if (!period) continue;
    const isNew = row.year_acquired === targetYear;
    const clientType = isNew ? 'New' : 'Existing';
    const key = `${period}|||${clientType}`;
    if (!periodClientMap.has(key)) {
      periodClientMap.set(key, new Set());
    }
    periodClientMap.get(key)!.add(row.patient_id);
  }

  return {
    labels,
    series: seriesLabels.map(label => ({
      label,
      values: labels.map(period => periodClientMap.get(`${period}|||${label}`)?.size || 0),
    })),
  };
}

function clientTypeSpendingTrend(rows: InsightAnalyticsRow[], targetYear: number): InsightStackedSeries {
  const dayCount = dateSpanDays(rows);
  const periodForRow = (row: InsightAnalyticsRow) => {
    const date = String(row.invoice_date || '').slice(0, 10);
    return dayCount > 92 ? date.slice(0, 7) : date;
  };

  const labels = [...new Set(rows.map(periodForRow).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const seriesLabels = ['New', 'Existing'];

  const periodData = new Map<string, { revenue: number; clients: Set<string> }>();

  for (const row of rows) {
    const period = periodForRow(row);
    if (!period) continue;
    const isNew = row.year_acquired === targetYear;
    const clientType = isNew ? 'New' : 'Existing';
    const key = `${period}|||${clientType}`;

    const current = periodData.get(key) || { revenue: 0, clients: new Set<string>() };
    current.revenue += numeric(row.payments_applied);
    if (row.patient_id) {
      current.clients.add(row.patient_id);
    }
    periodData.set(key, current);
  }

  return {
    labels,
    series: seriesLabels.map(label => ({
      label,
      values: labels.map(period => {
        const data = periodData.get(`${period}|||${label}`);
        if (!data || data.clients.size === 0) return 0;
        return round(safeDivide(data.revenue, data.clients.size));
      }),
    })),
  };
}

function clientTypeSpendingDistribution(rows: InsightAnalyticsRow[], targetYear: number): InsightMetricRow[] {
  const grouped = new Map<string, MetricAccumulator>();
  for (const row of rows) {
    const clientType = row.year_acquired === targetYear ? 'New' : 'Existing';
    addMetric(grouped, clientType, row);
  }
  return metricRows(grouped, ['New', 'Existing']);
}

function clientTypeBySourceCategory(rows: InsightAnalyticsRow[], targetYear: number): InsightStackedSeries {
  const labels = [...new Set(rows.map(row => sourceCategoryLabel(row.client_source_category)).filter(Boolean))].sort((a, b) => {
    const aIndex = SOURCE_CATEGORY_ORDER.indexOf(a);
    const bIndex = SOURCE_CATEGORY_ORDER.indexOf(b);
    if (aIndex !== -1 || bIndex !== -1) {
      return (aIndex === -1 ? 999 : aIndex) - (bIndex === -1 ? 999 : bIndex);
    }
    return a.localeCompare(b);
  });
  const seriesLabels = ['New', 'Existing'];
  const grouped = new Map<string, Set<string>>();

  for (const row of rows) {
    if (!row.patient_id) continue;
    const sourceCategory = sourceCategoryLabel(row.client_source_category);
    const clientType = row.year_acquired === targetYear ? 'New' : 'Existing';
    const key = `${sourceCategory}|||${clientType}`;
    if (!grouped.has(key)) {
      grouped.set(key, new Set());
    }
    grouped.get(key)!.add(row.patient_id);
  }

  return {
    labels,
    series: seriesLabels.map(label => ({
      label,
      values: labels.map(sourceCategory => grouped.get(`${sourceCategory}|||${label}`)?.size || 0),
    })),
  };
}
