import { AnalyticsDateRange, AnalyticsProductType, AnalyticsServiceType, DailyPerformance, DistributionMetric, MonthlyMetric, PerformanceInsights, PerformanceOverview } from '../../types/analytics';
import { proratedMonthTarget } from './helpers';

type LocalPreviewOptions = {
  dateRange?: AnalyticsDateRange;
  productType?: AnalyticsProductType;
  serviceType?: AnalyticsServiceType | null;
  sourceCategory?: string | null;
  sourceDetail?: string | null;
  serviceCategory?: string | null;
  therapistId?: string | null;
};

const baseMonthlyRows: MonthlyMetric[] = [
  { month: '2026-01', revenue: 7692, target_revenue: 7692, revenue_target_achieved: 100, sessions_sold: 75, target_sessions: 76, sessions_target_achieved: 98.7 },
  { month: '2026-02', revenue: 13564, target_revenue: 13564, revenue_target_achieved: 100, sessions_sold: 131, target_sessions: 147, sessions_target_achieved: 89.1 },
  { month: '2026-03', revenue: 8729, target_revenue: 8729, revenue_target_achieved: 100, sessions_sold: 85, target_sessions: 101, sessions_target_achieved: 84.2 },
  { month: '2026-04', revenue: 11120, target_revenue: 13012, revenue_target_achieved: 85.5, sessions_sold: 112, target_sessions: 142, sessions_target_achieved: 78.9 },
  { month: '2026-05', revenue: 10204, target_revenue: 16100, revenue_target_achieved: 63.4, sessions_sold: 105, target_sessions: 175, sessions_target_achieved: 60 },
  { month: '2026-06', revenue: 12000, target_revenue: 15266, revenue_target_achieved: 78.6, sessions_sold: 110, target_sessions: 166, sessions_target_achieved: 66.3 },
  { month: '2026-07', revenue: 13000, target_revenue: 17405, revenue_target_achieved: 74.7, sessions_sold: 120, target_sessions: 190, sessions_target_achieved: 63.2 },
  { month: '2026-08', revenue: 14000, target_revenue: 20544, revenue_target_achieved: 68.1, sessions_sold: 130, target_sessions: 224, sessions_target_achieved: 58.0 },
  { month: '2026-09', revenue: 15000, target_revenue: 23183, revenue_target_achieved: 64.7, sessions_sold: 140, target_sessions: 253, sessions_target_achieved: 55.3 },
  { month: '2026-10', revenue: 16000, target_revenue: 25321, revenue_target_achieved: 63.2, sessions_sold: 150, target_sessions: 276, sessions_target_achieved: 54.3 },
  { month: '2026-11', revenue: 17000, target_revenue: 28041, revenue_target_achieved: 60.6, sessions_sold: 160, target_sessions: 305, sessions_target_achieved: 52.5 },
  { month: '2026-12', revenue: 18000, target_revenue: 26032, revenue_target_achieved: 69.1, sessions_sold: 170, target_sessions: 284, sessions_target_achieved: 59.9 },
];

const dailySalesSeed = [1120, 1560, 980, 1120, 1410, 1040, 1750, 1330, 890, 1460, 1180, 1290, 1210, 1680, 930, 1100, 1370, 1160, 1440, 1320, 1010, 1280, 940, 1150, 1180, 1260, 1090, 1380, 1020, 1190, 990];
const dailySessionsSeed = [12, 16, 10, 12, 14, 11, 18, 14, 9, 15, 12, 13, 13, 17, 10, 11, 14, 12, 15, 14, 10, 13, 10, 12, 12, 13, 11, 14, 11, 12, 10];

const serviceScale: Record<string, number> = {
  Physiotherapy: 0.72,
  Acupuncture: 0.16,
  Consultation: 0.05,
  'Sports Therapy': 0.07,
  'MSK Rehab': 0.05,
  'Cardiac Rehab': 0.03,
  'Neuro Rehab': 0.04,
  'Stroke Rehab': 0.03,
  'Home Physio': 0.05,
};

const previewInsightRows = [
  { location: 'Prime Motion Ipoh', source_category: 'Referrals', source_value: 'Referral', source_detail: 'DR-SURESH', service_category: 'Physiotherapy', age_group: '30-59', revenue: 18400, sessions: 178, clients: 34 },
  { location: 'Prime Motion Ipoh', source_category: 'Marketing', source_value: 'Marketing', source_detail: 'Google Ads', service_category: 'Sports Therapy', age_group: '0-29', revenue: 8900, sessions: 82, clients: 19 },
  { location: 'Prime Motion Ipoh', source_category: 'Walk-in', source_value: 'Walk-In', source_detail: 'Walk-In', service_category: 'Physiotherapy', age_group: '60-74', revenue: 7200, sessions: 70, clients: 15 },
  { location: 'Prime Motion Ipoh', source_category: 'Social Media', source_value: 'Social Media', source_detail: 'Instagram', service_category: 'Acupuncture', age_group: '30-59', revenue: 5100, sessions: 52, clients: 14 },
  { location: 'Prime Motion Ipoh', source_category: 'Patients', source_value: 'Patients', source_detail: 'Patient Referral', service_category: 'Consultation', age_group: '75+', revenue: 3600, sessions: 31, clients: 11 },
  { location: 'Prime Motion Ipoh', source_category: 'Other', source_value: 'Other', source_detail: 'Other', service_category: 'MSK Rehab', age_group: 'Unknown', revenue: 2400, sessions: 24, clients: 8 },
];

function todayRange(fallback: AnalyticsDateRange): AnalyticsDateRange {
  return fallback;
}

function optionRange(options: LocalPreviewOptions | undefined, fallback: AnalyticsDateRange): AnalyticsDateRange {
  return options?.dateRange || todayRange(fallback);
}

function round(value: number, digits = 0) {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

function percent(numerator: number, denominator: number) {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function previewScale(options?: LocalPreviewOptions) {
  if (options?.productType === 'product') return 0.08;
  if (options?.serviceType === 'At Home' || options?.serviceType === 'Onsite') return 0;
  if (options?.productType === 'service' && options.serviceCategory) {
    return serviceScale[options.serviceCategory] || 0.04;
  }
  if (options?.productType === 'service') return 0.92;
  return 1;
}

function scaledRows(rows: DistributionMetric[], scale: number) {
  return rows.map(row => ({
    ...row,
    value: round(row.value * scale),
    revenue: row.revenue !== undefined ? round(row.revenue * scale) : undefined
  }));
}

function serviceTypeDistribution(options: LocalPreviewOptions | undefined, sessions: number): DistributionMetric[] {
  if (options?.productType === 'product') return [];
  if (options?.serviceType === 'At Home' || options?.serviceType === 'Onsite') return [];
  if (options?.serviceType === 'At Center') return [{ label: 'At Center', value: sessions, revenue: sessions * 100 }];
  return [{ label: 'At Center', value: sessions, revenue: sessions * 100 }];
}

function serviceCategoryDistribution(options: LocalPreviewOptions | undefined, sessions: number): DistributionMetric[] {
  if (options?.productType === 'product') return [];
  if (options?.serviceType === 'At Home' || options?.serviceType === 'Onsite') return [];
  if (options?.serviceCategory) return [{ label: options.serviceCategory, value: sessions, revenue: sessions * 100 }];
  return scaledRows([
    { label: 'Physiotherapy', value: 72, revenue: 72 * 100 },
    { label: 'Acupuncture', value: 16, revenue: 16 * 100 },
    { label: 'Consultation', value: 5, revenue: 5 * 100 },
    { label: 'Sports Therapy', value: 7, revenue: 7 * 100 },
  ], sessions / 100);
}

function dateString(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function datesInRange(dateRange: AnalyticsDateRange) {
  const from = new Date(`${dateRange.from}T00:00:00`);
  const to = new Date(`${dateRange.to}T00:00:00`);
  const dates: string[] = [];

  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    dates.push(dateString(d.getFullYear(), d.getMonth(), d.getDate()));
  }

  return dates;
}

function monthOverlapRatio(month: string, dateRange: AnalyticsDateRange) {
  const [year, monthVal] = month.split('-').map(Number);
  const monthIndex = monthVal - 1;
  const monthStart = new Date(year, monthIndex, 1);
  const monthEnd = new Date(year, monthIndex + 1, 0);
  const from = new Date(`${dateRange.from}T00:00:00`);
  const to = new Date(`${dateRange.to}T00:00:00`);
  const overlapStart = from > monthStart ? from : monthStart;
  const overlapEnd = to < monthEnd ? to : monthEnd;

  if (overlapStart > overlapEnd) return 0;

  const overlapDays = Math.floor((overlapEnd.getTime() - overlapStart.getTime()) / 86400000) + 1;
  return overlapDays / monthEnd.getDate();
}

function monthlyRowsForRange(dateRange: AnalyticsDateRange, scale: number) {
  return baseMonthlyRows
    .map(row => {
      const ratio = monthOverlapRatio(row.month, dateRange);
      if (!ratio) return null;

      const revenue = round(row.revenue * ratio * scale);
      const targetRevenue = round(row.target_revenue * ratio * scale);
      const sessionsSold = round(row.sessions_sold * ratio * scale);
      const targetSessions = round(row.target_sessions * ratio * scale);

      return {
        month: row.month,
        revenue,
        target_revenue: targetRevenue,
        revenue_target_achieved: percent(revenue, targetRevenue),
        sessions_sold: sessionsSold,
        target_sessions: targetSessions,
        sessions_target_achieved: percent(sessionsSold, targetSessions),
      };
    })
    .filter(Boolean) as MonthlyMetric[];
}

export function localPreviewDailyPerformance(options?: LocalPreviewOptions): DailyPerformance {
  const dateRange = optionRange(options, { from: '2026-05-01', to: '2026-05-27' });
  const scale = previewScale(options);
  const dates = datesInRange(dateRange);
  const salesTrend = dates.map(date => {
    const dayIndex = Number(date.slice(8, 10)) - 1;
    const value = round((dailySalesSeed[dayIndex] || 980) * scale);
    return { date, value };
  });
  const sessionsTrend = dates.map(date => {
    const dayIndex = Number(date.slice(8, 10)) - 1;
    const value = round((dailySessionsSeed[dayIndex] || 10) * scale);
    return { date, value };
  });
  const actualSales = sum(salesTrend.map(row => row.value));
  const actualSessions = sum(sessionsTrend.map(row => row.value));
  const monthSalesTarget = round(16100 * scale);
  const monthSessionTarget = round(175 * scale);
  const mtdSalesTarget = proratedMonthTarget(monthSalesTarget, dateRange.to);
  const mtdSessionTarget = proratedMonthTarget(monthSessionTarget, dateRange.to);
  const lastYearActualSales = round(actualSales * 0.93);
  const lastYearActualSessions = round(actualSessions * 0.9);

  return {
    date_range: dateRange,
    product_type: options?.productType || 'overall',
    service_type: options?.serviceType || null,
    service_category: options?.productType === 'service' ? options.serviceCategory || null : null,
    sales: {
      actual: actualSales,
      target: mtdSalesTarget,
      month_target: monthSalesTarget,
      target_achieved: percent(actualSales, mtdSalesTarget),
      last_year_actual: lastYearActualSales,
      last_year_variance: percent(actualSales - lastYearActualSales, lastYearActualSales),
    },
    sales_trend: salesTrend,
    sessions: {
      actual: actualSessions,
      target: mtdSessionTarget,
      month_target: monthSessionTarget,
      target_achieved: percent(actualSessions, mtdSessionTarget),
      last_year_actual: lastYearActualSessions,
      last_year_variance: percent(actualSessions - lastYearActualSessions, lastYearActualSessions),
    },
    sessions_trend: sessionsTrend,
    service_type_distribution: serviceTypeDistribution(options, actualSessions),
    service_category_distribution: serviceCategoryDistribution(options, actualSessions),
    client_sources_distribution: [
      { label: 'Referrals', value: Math.round(actualSessions * 0.4), revenue: round(actualSales * 0.42) },
      { label: 'Marketing', value: Math.round(actualSessions * 0.25), revenue: round(actualSales * 0.28) },
      { label: 'Walk-in', value: Math.round(actualSessions * 0.2), revenue: round(actualSales * 0.18) },
      { label: 'Social Media', value: Math.round(actualSessions * 0.1), revenue: round(actualSales * 0.08) },
      { label: 'Other', value: Math.round(actualSessions * 0.05), revenue: round(actualSales * 0.04) },
    ],
    package_distribution: [
      { label: 'Single Session', value: Math.round(actualSessions * 0.2), revenue: round(actualSales * 0.15) },
      { label: '3ss Package', value: Math.round(actualSessions * 0.25), revenue: round(actualSales * 0.25) },
      { label: '6ss Package', value: Math.round(actualSessions * 0.35), revenue: round(actualSales * 0.35) },
      { label: '12ss Package', value: Math.round(actualSessions * 0.2), revenue: round(actualSales * 0.27) },
    ],
    appointment_density: [
      { day_of_week: 1, hour: 9, status: 'completed', count: Math.round(4 * scale) },
      { day_of_week: 1, hour: 10, status: 'completed', count: Math.round(6 * scale) },
      { day_of_week: 1, hour: 10, status: 'no_show', count: Math.round(1 * scale) },
      { day_of_week: 2, hour: 14, status: 'completed', count: Math.round(5 * scale) },
      { day_of_week: 3, hour: 11, status: 'completed', count: Math.round(7 * scale) },
      { day_of_week: 3, hour: 11, status: 'no_show', count: Math.round(2 * scale) },
      { day_of_week: 4, hour: 16, status: 'completed', count: Math.round(4 * scale) },
      { day_of_week: 5, hour: 15, status: 'no_show', count: Math.round(1 * scale) },
    ],
  };
}

export function localPreviewPerformanceOverview(options?: LocalPreviewOptions): PerformanceOverview {
  const dateRange = optionRange(options, { from: '2026-01-01', to: '2026-05-27' });
  const scale = previewScale(options);
  const monthlyPerformance = monthlyRowsForRange(dateRange, scale);
  const actualRevenue = sum(monthlyPerformance.map(row => row.revenue));
  const targetRevenue = sum(monthlyPerformance.map(row => row.target_revenue));
  const actualSessions = sum(monthlyPerformance.map(row => row.sessions_sold));
  const targetSessions = sum(monthlyPerformance.map(row => row.target_sessions));
  const lastYearActualRevenue = Math.round(actualRevenue * 0.92);
  const lastYearActualSessions = Math.round(actualSessions * 0.88);

  const fullYearTargetRevenue = sum(baseMonthlyRows.map(row => round(row.target_revenue * scale)));
  const fullYearTargetSessions = options?.productType === 'product' ? 0 : sum(baseMonthlyRows.map(row => round(row.target_sessions * scale)));

  return {
    date_range: dateRange,
    product_type: options?.productType || 'overall',
    service_type: options?.serviceType || null,
    service_category: options?.productType === 'service' ? options.serviceCategory || null : null,
    revenue: {
      actual: actualRevenue,
      target: targetRevenue,
      target_achieved: percent(actualRevenue, targetRevenue),
      last_year_actual: lastYearActualRevenue,
      last_year_variance: percent(actualRevenue - lastYearActualRevenue, lastYearActualRevenue),
      year_target: fullYearTargetRevenue,
      year_target_achieved: percent(actualRevenue, fullYearTargetRevenue),
    },
    sessions: {
      actual: actualSessions,
      target: targetSessions,
      target_achieved: percent(actualSessions, targetSessions),
      last_year_actual: lastYearActualSessions,
      last_year_variance: percent(actualSessions - lastYearActualSessions, lastYearActualSessions),
      year_target: fullYearTargetSessions,
      year_target_achieved: percent(actualSessions, fullYearTargetSessions),
    },
    ytd_averages: {
      price_per_session: 94,
      sessions_per_client: 5.1,
      spending_per_client: 482,
      purchases_per_client: 1.31,
    },
    last_fy_benchmark_averages: {
      price_per_session: 107,
      sessions_per_client: 5.31,
      spending_per_client: 566,
      purchases_per_client: 1.71,
    },
    monthly_performance: monthlyPerformance.filter(row => row.month <= dateRange.to.slice(0, 7)),
    service_type_distribution: serviceTypeDistribution(options, actualSessions),
    service_category_distribution: serviceCategoryDistribution(options, actualSessions),
    package_distribution: {
      last_fy: scaledRows([
        { label: 'Single Session', value: 154, revenue: 154 * 90 },
        { label: '12ss Package', value: 166, revenue: 166 * 95 },
        { label: '3ss Package', value: 236, revenue: 236 * 100 },
        { label: '6ss Package', value: 444, revenue: 444 * 105 },
      ], scale),
      ytd: scaledRows([
        { label: 'Single Session', value: 96, revenue: 96 * 90 },
        { label: '3ss Package', value: 242, revenue: 242 * 100 },
        { label: '12ss Package', value: 283, revenue: 283 * 95 },
        { label: '6ss Package', value: 378, revenue: 378 * 105 },
      ], scale),
    },
    customer_profile: {
      last_fy: scaledRows([
        { label: '0-29', value: 112, revenue: 112 * 98 },
        { label: '30-59', value: 540, revenue: 540 * 102 },
        { label: '60-74', value: 260, revenue: 260 * 100 },
        { label: '75+', value: 88, revenue: 88 * 95 },
      ], scale),
      ytd: scaledRows([
        { label: '0-29', value: 54, revenue: 54 * 98 },
        { label: '30-59', value: 276, revenue: 276 * 102 },
        { label: '60-74', value: 132, revenue: 132 * 100 },
        { label: '75+', value: 38, revenue: 38 * 95 },
      ], scale),
    },
    customer_loyalty: scaledRows([
      { label: '2026', value: 672, revenue: 672 * 100 },
      { label: '2025', value: 194, revenue: 194 * 100 },
      { label: '2024', value: 67, revenue: 67 * 100 },
      { label: '2023', value: 67, revenue: 67 * 100 },
    ], scale),
    referral_sources: scaledRows([
      { label: 'Referrals', value: 188, revenue: 188 * 100 },
      { label: 'Marketing', value: 142, revenue: 142 * 100 },
      { label: 'Walk-in', value: 96, revenue: 96 * 100 },
      { label: 'Social Media', value: 64, revenue: 64 * 100 },
      { label: 'Other', value: 39, revenue: 39 * 100 },
    ], scale),
  };
}

export function localPreviewPerformanceInsights(options?: LocalPreviewOptions): PerformanceInsights {
  const dateRange = optionRange(options, { from: '2026-01-01', to: '2026-05-27' });
  const rows = previewInsightRows
    .filter(row => !options?.sourceCategory || row.source_value.toLowerCase() === options.sourceCategory.toLowerCase())
    .filter(row => !options?.sourceDetail || row.source_detail === options.sourceDetail)
    .filter(row => !options?.serviceCategory || row.service_category === options.serviceCategory);
  const totals = rows.reduce((result, row) => {
    result.revenue += row.revenue;
    result.sessions += row.sessions;
    result.clients += row.clients;
    return result;
  }, { revenue: 0, sessions: 0, clients: 0 });
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05'];

  const metricRows = (key: 'location' | 'source_category' | 'source_detail' | 'service_category' | 'age_group') => {
    const grouped = new Map<string, { revenue: number; sessions: number; clients: number }>();
    for (const row of rows) {
      const label = row[key];
      const current = grouped.get(label) || { revenue: 0, sessions: 0, clients: 0 };
      current.revenue += row.revenue;
      current.sessions += row.sessions;
      current.clients += row.clients;
      grouped.set(label, current);
    }
    return [...grouped.entries()]
      .map(([label, value]) => ({
        label,
        revenue: round(value.revenue),
        sessions: round(value.sessions),
        clients: value.clients,
        avg_spend_per_client: round(value.revenue / Math.max(value.clients, 1)),
        revenue_per_session: round(value.revenue / Math.max(value.sessions, 1)),
        sessions_per_client: round(value.sessions / Math.max(value.clients, 1), 2),
      }))
      .sort((a, b) => b.revenue - a.revenue);
  };

  const serviceRows = metricRows('service_category');
  const locationRows = metricRows('location');
  const ageRows = metricRows('age_group');
  const sourceCategoryRows = metricRows('source_category');
  const sourceDetailRows = metricRows('source_detail');
  const services = [...new Set(previewInsightRows.map(row => row.service_category))];

  return {
    date_range: dateRange,
    filters: {
      location_id: 'all',
      source_category: options?.sourceCategory || null,
      source_detail: options?.sourceDetail || null,
      service_category: options?.serviceCategory || null,
    },
    filter_options: {
      source_categories: [
        { label: 'All source categories', value: '' },
        ...metricRows('source_category').map(row => ({
          label: row.label,
          value: previewInsightRows.find(sourceRow => sourceRow.source_category === row.label)?.source_value || row.label.toLowerCase(),
        })),
      ],
      source_details: [
        { label: 'All source details', value: '' },
        ...metricRows('source_detail').map(row => ({ label: row.label, value: row.label })),
      ],
      service_categories: [
        { label: 'All service categories', value: '' },
        ...services.map(service => ({ label: service, value: service })),
      ],
    },
    kpis: {
      revenue: round(totals.revenue),
      sessions: round(totals.sessions),
      clients: totals.clients,
      avg_revenue_per_session: round(totals.revenue / Math.max(totals.sessions, 1)),
      avg_spend_per_client: round(totals.revenue / Math.max(totals.clients, 1)),
      avg_sessions_per_client: round(totals.sessions / Math.max(totals.clients, 1), 2),
      top_source_category: sourceCategoryRows[0]?.label || 'No data',
      top_service_category: serviceRows[0]?.label || 'No data',
      highest_spending_age_group: [...ageRows].sort((a, b) => b.avg_spend_per_client - a.avg_spend_per_client)[0]?.label || 'No data',
      highest_spending_location: [...locationRows].sort((a, b) => b.avg_spend_per_client - a.avg_spend_per_client)[0]?.label || 'No data',
    },
    sales_by_service: previewStack(months, rows, 'revenue'),
    volume_by_service: previewStack(months, rows, 'sessions'),
    client_type_distribution: {
      labels: months,
      series: [
        { label: 'New', values: months.map((_, index) => Math.round(15 + Math.sin(index) * 3)) },
        { label: 'Existing', values: months.map((_, index) => Math.round(8 + Math.cos(index) * 2)) }
      ],
    },
    client_type_spending_trend: {
      labels: months,
      series: [
        { label: 'New', values: months.map((_, index) => Math.round(180 + Math.sin(index) * 20)) },
        { label: 'Existing', values: months.map((_, index) => Math.round(240 + Math.cos(index) * 30)) }
      ],
    },
    client_type_spending_distribution: previewClientTypeSpendingDistribution(rows),
    client_type_by_source_category: previewClientTypeBySourceCategory(rows),
    revenue_by_location_trend: previewLocationTrend(months, rows),
    source_category_distribution: sourceCategoryRows,
    source_detail_distribution: sourceDetailRows,
    service_category_performance: serviceRows,
    location_performance: locationRows,
    age_group_performance: ageRows,
    location_age_heatmap: previewHeatmap(rows, 'location', 'age_group'),
    location_source_heatmap: previewHeatmap(rows, 'location', 'source_category'),
    location_service_heatmap: previewHeatmap(rows, 'location', 'service_category'),
    age_source_heatmap: previewHeatmap(rows, 'age_group', 'source_category'),
    age_service_heatmap: previewHeatmap(rows, 'age_group', 'service_category'),
    service_source_heatmap: previewHeatmap(rows, 'source_category', 'service_category'),
    service_mix_by_location: {
      labels: locationRows.map(row => row.label),
      series: services.map(service => ({
        label: service,
        values: locationRows.map(location => rows
          .filter(row => row.location === location.label && row.service_category === service)
          .reduce((total, row) => total + row.revenue, 0)),
      })),
    },
    source_quality: sourceDetailRows.map(row => ({
      label: row.label,
      source_category: previewInsightRows.find(sourceRow => sourceRow.source_detail === row.label)?.source_category || 'Other',
      revenue: row.revenue,
      sessions: row.sessions,
      clients: row.clients,
      avg_spend_per_client: row.avg_spend_per_client,
    })),
    segment_rows: rows.map(row => ({
      label: `${row.source_category} / ${row.service_category}`,
      source_category: row.source_category,
      source_detail: row.source_detail,
      location: row.location,
      service_category: row.service_category,
      age_group: row.age_group,
      revenue: row.revenue,
      sessions: row.sessions,
      clients: row.clients,
      avg_spend_per_client: round(row.revenue / Math.max(row.clients, 1)),
      revenue_per_session: round(row.revenue / Math.max(row.sessions, 1)),
      sessions_per_client: round(row.sessions / Math.max(row.clients, 1), 2),
    })),
  };
}

function previewStack(months: string[], rows: typeof previewInsightRows, metric: 'revenue' | 'sessions') {
  const services = [...new Set(rows.map(row => row.service_category))];
  return {
    labels: months,
    series: services.map(service => ({
      label: service,
      values: months.map((_, index) => round(rows
        .filter(row => row.service_category === service)
        .reduce((total, row) => total + row[metric] * (0.16 + index * 0.02), 0))),
    })),
  };
}

function previewLocationTrend(months: string[], rows: typeof previewInsightRows) {
  const locations = [...new Set(rows.map(row => row.location))];
  return {
    labels: months,
    series: locations.map(location => ({
      label: location,
      values: months.map((_, index) => round(rows
        .filter(row => row.location === location)
        .reduce((total, row) => total + row.revenue * (0.16 + index * 0.02), 0))),
    })),
  };
}

function previewClientTypeBySourceCategory(rows: typeof previewInsightRows) {
  const labels = [...new Set(rows.map(row => row.source_category))];
  return {
    labels,
    series: [
      {
        label: 'New',
        values: labels.map(label => rows
          .filter(row => row.source_category === label)
          .reduce((total, row) => total + Math.round(row.clients * 0.58), 0)),
      },
      {
        label: 'Existing',
        values: labels.map(label => rows
          .filter(row => row.source_category === label)
          .reduce((total, row) => total + Math.max(row.clients - Math.round(row.clients * 0.58), 0), 0)),
      },
    ],
  };
}

function previewClientTypeSpendingDistribution(rows: typeof previewInsightRows) {
  const totals = rows.reduce((result, row) => {
    result.revenue += row.revenue;
    result.sessions += row.sessions;
    result.clients += row.clients;
    return result;
  }, { revenue: 0, sessions: 0, clients: 0 });
  const newRevenue = round(totals.revenue * 0.52);
  const existingRevenue = Math.max(round(totals.revenue - newRevenue), 0);
  const newSessions = Math.round(totals.sessions * 0.56);
  const existingSessions = Math.max(totals.sessions - newSessions, 0);
  const newClients = Math.round(totals.clients * 0.58);
  const existingClients = Math.max(totals.clients - newClients, 0);

  return [
    {
      label: 'New',
      revenue: newRevenue,
      sessions: newSessions,
      clients: newClients,
      avg_spend_per_client: round(newRevenue / Math.max(newClients, 1)),
      revenue_per_session: round(newRevenue / Math.max(newSessions, 1)),
      sessions_per_client: round(newSessions / Math.max(newClients, 1), 2),
    },
    {
      label: 'Existing',
      revenue: existingRevenue,
      sessions: existingSessions,
      clients: existingClients,
      avg_spend_per_client: round(existingRevenue / Math.max(existingClients, 1)),
      revenue_per_session: round(existingRevenue / Math.max(existingSessions, 1)),
      sessions_per_client: round(existingSessions / Math.max(existingClients, 1), 2),
    },
  ];
}

function previewHeatmap(
  rows: typeof previewInsightRows,
  rowKey: 'location' | 'source_category' | 'age_group',
  columnKey: 'age_group' | 'service_category' | 'source_category'
) {
  const rowLabels = [...new Set(rows.map(row => row[rowKey]))];
  const columnLabels = [...new Set(rows.map(row => row[columnKey]))];
  const grouped = new Map<string, { revenue: number; sessions: number; clients: number }>();

  for (const row of rows) {
    const key = `${row[rowKey]}|||${row[columnKey]}`;
    const current = grouped.get(key) || { revenue: 0, sessions: 0, clients: 0 };
    current.revenue += row.revenue;
    current.sessions += row.sessions;
    current.clients += row.clients;
    grouped.set(key, current);
  }

  return {
    rows: rowLabels,
    columns: columnLabels,
    cells: [...grouped.entries()].map(([key, value]) => {
      const [row, column] = key.split('|||');
      return {
        row,
        column,
        revenue: round(value.revenue),
        sessions: value.sessions,
        clients: value.clients,
        avg_spend_per_client: round(value.revenue / Math.max(value.clients, 1)),
      };
    }),
  };
}

export function localPreviewOperationsDailyOverview(options?: LocalPreviewOptions): any {
  const dateRange = optionRange(options, { from: '2026-05-01', to: '2026-05-27' });
  const scale = options?.serviceCategory
    ? serviceScale[options.serviceCategory] || 0.04
    : previewScale(options);
  const dayCount = Math.max(datesInRange(dateRange).length, 1);
  const revenue = round(12000 * scale * (dayCount / 27));
  const dailyRevenueTarget = round((15266 * scale) / 30);
  const sessions = round(110 * scale * (dayCount / 27), 1);
  const dailySessionsTarget = round((166 * scale) / 30, 1);

  return {
    date_range: dateRange,
    service_type: options?.serviceType || null,
    service_category: options?.serviceCategory || null,
    kpis: {
      delivered_sessions: Math.round(180 * scale),
      new_clients: Math.round(55 * scale),
      repeat_clients: Math.round(125 * scale),
      actual_revenue: revenue,
      average_daily_revenue_target: dailyRevenueTarget,
      daily_revenue_target_achieved: percent(revenue, dailyRevenueTarget),
      actual_sessions_sold: sessions,
      average_daily_sessions_target: dailySessionsTarget,
      daily_sessions_target_achieved: percent(sessions, dailySessionsTarget),
    },
    client_source_distribution: [
      { label: 'Referrals', value: Math.round(75 * scale) },
      { label: 'Marketing', value: Math.round(45 * scale) },
      { label: 'Walk-in', value: Math.round(30 * scale) },
      { label: 'Social Media', value: Math.round(20 * scale) },
      { label: 'Patients', value: Math.round(15 * scale) },
      { label: 'Other', value: Math.round(5 * scale) },
    ],
    client_type_sessions_distribution: [
      { label: 'New Client', value: Math.round(sessions * 0.35), revenue: round(revenue * 0.38) },
      { label: 'Existing Client', value: Math.round(sessions * 0.65), revenue: round(revenue * 0.62) },
    ],
    new_client_sources_distribution: [
      { label: 'Referrals', value: Math.round(sessions * 0.35 * 0.3), revenue: round(revenue * 0.38 * 0.32) },
      { label: 'Marketing', value: Math.round(sessions * 0.35 * 0.4), revenue: round(revenue * 0.38 * 0.42) },
      { label: 'Walk-In', value: Math.round(sessions * 0.35 * 0.15), revenue: round(revenue * 0.38 * 0.14) },
      { label: 'Social Media', value: Math.round(sessions * 0.35 * 0.1), revenue: round(revenue * 0.38 * 0.08) },
      { label: 'Other', value: Math.round(sessions * 0.35 * 0.05), revenue: round(revenue * 0.38 * 0.04) },
    ],
    service_category_by_therapist: {
      therapists: ['Dr. Evelyn Rogers', 'Michael Chen', 'Sarah Jenkins'],
      categories: [
        { label: 'Physiotherapy', values: [Math.round(45 * scale), Math.round(30 * scale), Math.round(10 * scale)] },
        { label: 'Sports Therapy', values: [Math.round(15 * scale), Math.round(35 * scale), Math.round(5 * scale)] },
        { label: 'Acupuncture', values: [Math.round(20 * scale), Math.round(5 * scale), Math.round(15 * scale)] },
        { label: 'Consultation', values: [Math.round(10 * scale), Math.round(10 * scale), Math.round(5 * scale)] },
      ],
    },
    appointment_density: [
      { day_of_week: 1, hour: 9, status: 'completed', count: Math.round(4 * scale) },
      { day_of_week: 1, hour: 10, status: 'completed', count: Math.round(6 * scale) },
      { day_of_week: 1, hour: 10, status: 'no_show', count: Math.round(1 * scale) },
      { day_of_week: 2, hour: 14, status: 'completed', count: Math.round(5 * scale) },
      { day_of_week: 3, hour: 11, status: 'completed', count: Math.round(7 * scale) },
      { day_of_week: 3, hour: 11, status: 'no_show', count: Math.round(2 * scale) },
      { day_of_week: 4, hour: 16, status: 'completed', count: Math.round(4 * scale) },
      { day_of_week: 5, hour: 15, status: 'no_show', count: Math.round(1 * scale) },
    ],
  };
}

