export type AnalyticsProductType = 'overall' | 'service' | 'product';
export type AnalyticsServiceType = 'At Center' | 'At Home' | 'Onsite';

export interface AnalyticsDateRange {
  from: string;
  to: string;
}

export interface KpiValue {
  actual: number;
  target: number;
  target_achieved: number;
}

export interface PerformanceComparisonKpiValue extends KpiValue {
  last_year_actual: number;
  last_year_variance: number;
  year_target?: number;
  year_target_achieved?: number;
}

export interface MonthlyMetric {
  month: string;
  revenue: number;
  target_revenue: number;
  revenue_target_achieved: number;
  sessions_sold: number;
  target_sessions: number;
  sessions_target_achieved: number;
}

export interface DistributionMetric {
  label: string;
  value: number;
  revenue?: number;
  clients?: number;
  sessions?: number;
}

export interface PerformanceOverview {
  date_range: AnalyticsDateRange;
  product_type: AnalyticsProductType;
  service_type: AnalyticsServiceType | null;
  service_category: string | null;
  revenue: PerformanceComparisonKpiValue;
  sessions: PerformanceComparisonKpiValue;
  ytd_averages: AnalyticsAverages;
  last_fy_benchmark_averages: AnalyticsAverages;
  monthly_performance: MonthlyMetric[];
  service_type_distribution: DistributionMetric[];
  service_category_distribution: DistributionMetric[];
  package_distribution: {
    last_fy: DistributionMetric[];
    ytd: DistributionMetric[];
  };
  customer_profile: {
    last_fy: DistributionMetric[];
    ytd: DistributionMetric[];
  };
  customer_loyalty: DistributionMetric[];
  referral_sources: DistributionMetric[];
}

export interface AnalyticsAverages {
  price_per_session: number;
  sessions_per_client: number;
  spending_per_client: number;
  purchases_per_client: number;
}

export interface DailyPerformancePoint {
  date: string;
  value: number;
}

export interface DailyPerformanceSummary extends PerformanceComparisonKpiValue {
  month_target: number;
}

export interface AppointmentDensityCell {
  day_of_week: number;
  hour: number;
  status: 'completed' | 'cancelled' | 'no_show';
  count: number;
}

export interface DailyPerformance {
  date_range: AnalyticsDateRange;
  product_type: AnalyticsProductType;
  service_type: AnalyticsServiceType | null;
  service_category: string | null;
  sales: DailyPerformanceSummary;
  sales_trend: DailyPerformancePoint[];
  sessions: DailyPerformanceSummary;
  sessions_trend: DailyPerformancePoint[];
  service_type_distribution: DistributionMetric[];
  service_category_distribution: DistributionMetric[];
  appointment_density?: AppointmentDensityCell[];
  client_sources_distribution: DistributionMetric[];
  package_distribution: DistributionMetric[];
  client_type_sessions_distribution?: DistributionMetric[];
  new_client_sources_distribution?: DistributionMetric[];
}

export interface DailyPerformanceRow {
  date: string;
  revenue: number;
  sessions_sold: number;
}

export interface TherapistPerformanceRow {
  therapist_id: string | null;
  therapist_name: string;
  completed_sessions: number;
  capacity_sessions: number;
  delivered_hours: number;
  unique_patients: number;
  working_days: number;
  utilization_rate: number;
  rebooking_rate: number;
  revenue: number;
  avg_revenue_per_session: number;
  hour_efficiency: number;
  abr: number | null;
}

export interface TherapistMonthlyLocationPerformance {
  location_id: string;
  location_name: string;
  month: string;
  delivered_sessions: number;
  capacity_sessions: number;
  productivity_rate: number;
  delivered_hours: number;
  unique_patients: number;
}

export interface TherapistPerformanceDashboard {
  rows: TherapistPerformanceRow[];
  monthly_by_location: TherapistMonthlyLocationPerformance[];
  practitioner_comparison: TherapistPerformanceRow[];
}

export interface InsightMetricRow {
  label: string;
  revenue: number;
  sessions: number;
  clients: number;
  avg_spend_per_client: number;
  revenue_per_session: number;
  sessions_per_client: number;
}

export interface InsightStackedSeries {
  labels: string[];
  series: Array<{
    label: string;
    values: number[];
  }>;
}

export interface InsightHeatmap {
  rows: string[];
  columns: string[];
  cells: Array<{
    row: string;
    column: string;
    revenue: number;
    sessions: number;
    clients: number;
    avg_spend_per_client: number;
  }>;
}

export interface InsightBubblePoint {
  label: string;
  source_category: string;
  revenue: number;
  sessions: number;
  clients: number;
  avg_spend_per_client: number;
}

export interface PerformanceInsights {
  date_range: AnalyticsDateRange;
  filters: {
    location_id: string;
    source_category: string | null;
    source_detail: string | null;
    service_category: string | null;
  };
  filter_options: {
    source_categories: Array<{ label: string; value: string }>;
    source_details: Array<{ label: string; value: string }>;
    service_categories: Array<{ label: string; value: string }>;
  };
  kpis: {
    revenue: number;
    sessions: number;
    clients: number;
    avg_revenue_per_session: number;
    avg_spend_per_client: number;
    avg_sessions_per_client: number;
    top_source_category: string;
    top_service_category: string;
    highest_spending_age_group: string;
    highest_spending_location: string;
  };
  sales_by_service: InsightStackedSeries;
  volume_by_service: InsightStackedSeries;
  client_type_distribution?: InsightStackedSeries;
  client_type_spending_trend?: InsightStackedSeries;
  client_type_spending_distribution: InsightMetricRow[];
  client_type_by_source_category: InsightStackedSeries;
  revenue_by_location_trend: InsightStackedSeries;
  source_category_distribution: InsightMetricRow[];
  source_detail_distribution: InsightMetricRow[];
  service_category_performance: InsightMetricRow[];
  location_performance: InsightMetricRow[];
  age_group_performance: InsightMetricRow[];
  location_age_heatmap: InsightHeatmap;
  location_source_heatmap: InsightHeatmap;
  location_service_heatmap: InsightHeatmap;
  age_source_heatmap: InsightHeatmap;
  age_service_heatmap: InsightHeatmap;
  service_source_heatmap: InsightHeatmap;
  service_mix_by_location: InsightStackedSeries;
  source_quality: InsightBubblePoint[];
  segment_rows: Array<InsightMetricRow & {
    source_category: string;
    source_detail: string;
    location: string;
    service_category: string;
    age_group: string;
  }>;
}
