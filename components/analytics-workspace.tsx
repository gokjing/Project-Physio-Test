'use client';

import { useEffect, useMemo, useState, useRef } from 'react';
import { Chart as ChartJS, registerables } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { CircleDollarSign, Gauge, UserRoundCheck, Clock, CalendarDays, ChevronDown, Building2, ClipboardList, Tag, Users, BarChart3, ArrowUp, ArrowDown, Target, Percent } from 'lucide-react';
import {
  AnalyticsProductType,
  AnalyticsServiceType,
  DailyPerformance,
  DistributionMetric,
  InsightHeatmap,
  InsightMetricRow,
  InsightStackedSeries,
  MonthlyMetric,
  PerformanceInsights,
  PerformanceOverview,
  TherapistPerformanceRow,
  TherapistPerformanceDashboard,
  AppointmentDensityCell,
} from '../types/analytics';
import { ClinicNetworkOverview } from '../types/clinics';
import { DashboardApiError, useResource } from './dashboard-api';
import DateRangePicker, { DateRangePreset, getDateRange, normalizeCustomRange, toDateInput, fromDateInput } from './date-range-picker';
import { CustomSelect } from './custom-select';

const STATIC_LOCATIONS = [
  { id: 'all', name: 'All Locations' },
  { id: 'd3b07384-d113-4956-a5d6-ec24d36ef5c3', name: 'Prime Motion Ipoh' },
];

type AnalyticsMode = 'overview' | 'daily' | 'therapists' | 'insights';


const serviceCategories = [
  'Physiotherapy',
  'Acupuncture',
  'Consultation',
  'Sports Therapy',
  'MSK Rehab',
  'Cardiac Rehab',
  'Neuro Rehab',
  'Stroke Rehab',
  'Home Physio',
];

ChartJS.register(...registerables);

const PACKAGE_DISTRIBUTION_COLORS: Record<string, string> = {
  'single session': '#003399',
  '3ss package': '#2970FF',
  '6ss package': '#5777D5',
  '10ss package': '#3BB5FF',
  '12ss package': '#9079D6',
  'free promo': '#DABFFF',
  '1 theraband': '#2C2A4A',
  unassigned: '#BFBFBF',
};

const AGE_GROUP_COLORS: Record<string, string> = {
  '0-29': '#003399',
  '30-59': '#2970FF',
  '60-74': '#9079D6',
  '75+': '#DABFFF',
  unknown: '#BFBFBF',
};

const SOURCE_CATEGORY_COLORS: Record<string, string> = {
  referrals: '#003399',
  'walk-in': '#2970FF',
  marketing: '#3BB5FF',
  'social media': '#9079D6',
  patients: '#DABFFF',
  'patient referral': '#DABFFF',
  other: '#BFBFBF',
};

const CLIENT_TYPE_COLORS: Record<string, string> = {
  new: '#3BB5FF',
  existing: '#003399',
};

const CLIENT_TYPE_MTD_COLORS: Record<string, string> = {
  'new client': '#3BB5FF',
  'new clients': '#3BB5FF',
  'repeat client': '#003399',
  'repeat clients': '#003399',
  'existing client': '#003399',
  'existing clients': '#003399',
  'new': '#3BB5FF',
  'repeat': '#003399',
  'existing': '#003399',
};

const DEFAULT_DISTRIBUTION_COLORS = ['#003399', '#3BB5FF', '#9079D6', '#DABFFF', '#2970FF', '#BFBFBF'];

const last12Months: Array<{ label: string; value: string }> = (() => {
  const list = [];
  const today = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const year = d.getFullYear();
    const monthIndex = d.getMonth();
    const monthVal = String(monthIndex + 1).padStart(2, '0');
    const label = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const value = `${year}-${monthVal}`;
    list.push({ label, value });
  }
  return list;
})();

export default function AnalyticsWorkspace({ mode }: { mode: AnalyticsMode }) {
  const today = toDateInput(new Date());
  
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const todayDate = new Date();
    const mm = String(todayDate.getMonth() + 1).padStart(2, '0');
    return `${todayDate.getFullYear()}-${mm}`;
  });
  const [therapistFromMonth, setTherapistFromMonth] = useState(() => {
    const todayDate = new Date();
    const mm = String(todayDate.getMonth() + 1).padStart(2, '0');
    return `${todayDate.getFullYear()}-${mm}`;
  });
  const [therapistToMonth, setTherapistToMonth] = useState(() => {
    const todayDate = new Date();
    const mm = String(todayDate.getMonth() + 1).padStart(2, '0');
    return `${todayDate.getFullYear()}-${mm}`;
  });
  const [overviewYear, setOverviewYear] = useState(() => String(new Date().getFullYear()));
  const [insightsDateRangePreset, setInsightsDateRangePreset] = useState<DateRangePreset>('this-year');
  const [insightsCustomFrom, setInsightsCustomFrom] = useState(today);
  const [insightsCustomTo, setInsightsCustomTo] = useState(today);

  const [productType, setProductType] = useState<AnalyticsProductType>('overall');
  const [serviceType, setServiceType] = useState('');
  const [serviceCategory, setServiceCategory] = useState('');
  const [sourceCategory, setSourceCategory] = useState('');
  const [sourceDetail, setSourceDetail] = useState('');
  const [locationId, setLocationId] = useState('all');
  const [therapistId, setTherapistId] = useState('');
  const overviewYearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const startYear = 2023;
    const years = [];
    for (let y = currentYear; y >= startYear; y--) {
      years.push(String(y));
    }
    return years;
  }, []);

  const { from, to } = useMemo(() => {
    if (mode === 'daily') {
      const year = parseInt(selectedMonth.slice(0, 4), 10);
      const month = parseInt(selectedMonth.slice(5, 7), 10) - 1; // 0-indexed
      const todayDate = new Date();

      const isCurrentMonth = todayDate.getFullYear() === year && todayDate.getMonth() === month;

      const fromVal = `${year}-${String(month + 1).padStart(2, '0')}-01`;
      let toVal = '';
      if (isCurrentMonth) {
        toVal = toDateInput(todayDate);
      } else {
        const lastDay = new Date(year, month + 1, 0).getDate();
        toVal = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      }
      return { from: fromVal, to: toVal };
    }

    if (mode === 'therapists') {
      return monthRange(therapistFromMonth, therapistToMonth);
    }

    if (mode === 'insights') {
      return insightsDateRangePreset === 'custom'
        ? normalizeCustomRange(insightsCustomFrom, insightsCustomTo)
        : getDateRange(insightsDateRangePreset, today);
    }

    const selectedYear = parseInt(overviewYear, 10);
    const currentYear = new Date().getFullYear();
    const year = Number.isFinite(selectedYear) ? selectedYear : currentYear;
    return {
      from: `${year}-01-01`,
      to: year === currentYear ? today : `${year}-12-31`,
    };
  }, [today, selectedMonth, mode, therapistFromMonth, therapistToMonth, insightsDateRangePreset, insightsCustomFrom, insightsCustomTo, overviewYear]);

  const locationPath = useMemo(() => {
    return `/api/clinics/locations?light=true`;
  }, []);
  const locations = useResource<ClinicNetworkOverview>(locationPath);

  const visibleLocations = useMemo(() => {
    const apiLocations = locations.data?.locations || [];
    const all = [...STATIC_LOCATIONS];
    for (const loc of apiLocations) {
      if (!all.some(item => item.id === loc.id)) {
        all.push({ id: loc.id, name: loc.name });
      }
    }
    return all;
  }, [locations.data?.locations]);

  const productTypeOptions = useMemo(() => [
    { label: 'Overall', value: 'overall' },
    { label: 'Service', value: 'service' },
    { label: 'Product', value: 'product' },
  ], []);

  const serviceCategoryOptions = useMemo(() => [
    { label: 'All service categories', value: '' },
    ...serviceCategories.map(cat => ({ label: cat, value: cat })),
  ], []);

  const serviceTypeOptions = useMemo(() => [
    { label: 'All types', value: '' },
    { label: 'At Center', value: 'At Center' },
    { label: 'At Home', value: 'At Home' },
    { label: 'On site', value: 'Onsite' },
  ], []);

  useEffect(() => {
    if (productType === 'product' && serviceType) {
      setServiceType('');
    }
  }, [productType, serviceType]);

  const locationOptions = useMemo(() => {
    return visibleLocations.map(loc => ({ label: loc.name, value: loc.id }));
  }, [visibleLocations]);

  const path = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    if (locationId) {
      params.set('location_id', locationId);
    }

    if (mode === 'insights') {
      if (sourceCategory) {
        params.set('source_category', sourceCategory);
      }
      if (sourceDetail) {
        params.set('source_detail', sourceDetail);
      }
      if (serviceCategory) {
        params.set('service_category', serviceCategory);
      }
    } else if (mode !== 'therapists') {
      params.set('product_type', productType);
      if (productType === 'service' && serviceCategory) {
        params.set('service_category', serviceCategory);
      }
      if (productType !== 'product' && serviceType) {
        params.set('service_type', serviceType);
      }
    }

    if (mode === 'therapists' && therapistId) {
      params.set('therapist_id', therapistId);
    }
    if (mode === 'therapists') {
      params.set('view', 'dashboard');
    }

    const endpoint = mode === 'overview'
      ? 'performance-overview'
      : mode === 'insights'
        ? 'performance-insights'
      : mode === 'therapists'
        ? 'therapist-performance'
        : 'daily-performance';
    return `/api/analytics/${endpoint}?${params.toString()}`;
  }, [from, locationId, mode, productType, serviceCategory, serviceType, sourceCategory, sourceDetail, therapistId, to]);

  const insightOptionsPath = useMemo(() => {
    if (mode !== 'insights') return null;
    const params = new URLSearchParams({ from, to });
    if (locationId) {
      params.set('location_id', locationId);
    }
    if (sourceCategory) {
      params.set('source_category', sourceCategory);
    }
    if (serviceCategory) {
      params.set('service_category', serviceCategory);
    }
    return `/api/analytics/performance-insights?${params.toString()}`;
  }, [from, locationId, mode, serviceCategory, sourceCategory, to]);
  const insightOptions = useResource<PerformanceInsights>(insightOptionsPath);
  const sourceCategoryOptions = insightOptions.data?.filter_options.source_categories || [{ label: 'All source categories', value: '' }];
  const sourceDetailOptions = insightOptions.data?.filter_options.source_details || [{ label: 'All source details', value: '' }];

  return (
    <div className="space-y-5">
      <section className="surface-panel p-4">
        <div className="mb-3 text-xs font-black uppercase text-brand-primary">Filter</div>
        <div className={`grid gap-3 items-end grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${
          mode === 'insights' || mode === 'overview' || mode === 'daily' ? 'xl:grid-cols-5' : 'xl:grid-cols-4'
        }`}>
          {mode === 'daily' ? (
            <MonthPicker
              selectedMonth={selectedMonth}
              onChange={(value) => setSelectedMonth(value)}
              label="Select month"
            />
          ) : mode === 'therapists' ? (
            <MonthRangePicker
              fromMonth={therapistFromMonth}
              toMonth={therapistToMonth}
              onChange={(from, to) => {
                setTherapistFromMonth(from);
                setTherapistToMonth(to);
              }}
              label="Select month range"
            />
          ) : mode === 'insights' ? (
            <DateRangePicker
              preset={insightsDateRangePreset}
              customFrom={insightsCustomFrom}
              customTo={insightsCustomTo}
              todayVal={today}
              onChange={(preset, fromValue, toValue) => {
                setInsightsDateRangePreset(preset);
                setInsightsCustomFrom(fromValue);
                setInsightsCustomTo(toValue);
              }}
            />
          ) : (
            <YearPicker
              selectedYear={overviewYear}
              onChange={(value) => setOverviewYear(value)}
              options={overviewYearOptions}
              label="Select year"
            />
          )}
          {mode === 'insights' ? (
            <>
              <CustomSelect
                label="Source category"
                value={sourceCategory}
                onChange={(val) => {
                  setSourceCategory(val);
                  setSourceDetail('');
                }}
                options={sourceCategoryOptions}
                icon={Tag}
              />
              <CustomSelect
                label="Source detail"
                value={sourceDetail}
                onChange={setSourceDetail}
                options={sourceDetailOptions}
                icon={ClipboardList}
              />
            </>
          ) : mode !== 'therapists' ? (
            <CustomSelect
              label="Product type"
              value={productType}
              onChange={(val) => setProductType(val as AnalyticsProductType)}
              options={productTypeOptions}
              icon={Tag}
            />
          ) : null}
          {mode !== 'therapists' && mode !== 'insights' && productType !== 'product' ? (
            <CustomSelect
              label="Service type"
              value={serviceType}
              onChange={(val) => setServiceType(val as AnalyticsServiceType | '')}
              options={serviceTypeOptions}
              icon={ClipboardList}
            />
          ) : null}
          {mode !== 'therapists' ? (
            <CustomSelect
              label="Service category"
              value={productType === 'service' ? serviceCategory : ''}
              onChange={(val) => {
                setServiceCategory(val);
                if (val) setProductType('service');
              }}
              options={serviceCategoryOptions}
              icon={ClipboardList}
            />
          ) : null}
          <CustomSelect
            label="Clinic location"
            value={locationId}
            onChange={setLocationId}
            options={locationOptions}
            icon={Building2}
          />
        </div>
      </section>

      {mode === 'overview' && <OverviewView path={path} />}
      {mode === 'daily' && <DailyView path={path} />}
      {mode === 'therapists' && <TherapistsView path={path} />}
      {mode === 'insights' && <InsightsView path={path} />}
    </div>
  );
}

function OverviewView({ path }: { path: string }) {
  const { data, error, loading } = useResource<PerformanceOverview>(path);

  if (loading) return <LoadingPanel />;
  if (error || !data) return <ApiState error={error} />;

  return (
    <>
      <section className="grid gap-4 xl:grid-cols-2">
        <PerformanceKpiMatrixPanel
          bottomMiddle={{
            label: 'LY YTD actual',
            value: money(data.revenue.last_year_actual),
          }}
          bottomRight={{
            label: '% variance vs LY YTD actual',
            tone: data.revenue.last_year_variance >= 0 ? 'positive' : 'negative',
            value: signedPercent(data.revenue.last_year_variance),
          }}
          icon={CircleDollarSign}
          primary={{ label: 'Actual revenue', value: money(data.revenue.actual) }}
          title="Sales"
          topMiddle={{
            achievedPercent: data.revenue.year_target_achieved,
            detail: 'year target achieved',
            label: 'Year target',
            value: money(data.revenue.year_target || 0),
          }}
          topRight={{
            achievedPercent: data.revenue.target_achieved,
            detail: 'YTD target achieved',
            label: 'YTD target',
            value: money(data.revenue.target),
          }}
        />
        <PerformanceKpiMatrixPanel
          bottomMiddle={{
            label: 'LY YTD actual # sessions',
            value: number(data.sessions.last_year_actual),
          }}
          bottomRight={{
            label: '% variance vs LY YTD actual',
            tone: data.sessions.last_year_variance >= 0 ? 'positive' : 'negative',
            value: signedPercent(data.sessions.last_year_variance),
          }}
          icon={Gauge}
          primary={{ label: 'Actual # sessions sold', value: number(data.sessions.actual) }}
          title="Volume"
          topMiddle={{
            achievedPercent: data.sessions.year_target_achieved,
            detail: 'year target achieved',
            label: 'Year target # sessions',
            value: number(data.sessions.year_target || 0),
          }}
          topRight={{
            achievedPercent: data.sessions.target_achieved,
            detail: 'YTD target achieved',
            label: 'YTD target # sessions',
            value: number(data.sessions.target),
          }}
        />
      </section>
      <OtherKpisPanel
        benchmark={data.last_fy_benchmark_averages}
        metrics={data.ytd_averages}
      />
      <MonthlyPerformanceCharts rows={data.monthly_performance} />
      <ServiceMixCharts
        serviceCategories={data.service_category_distribution}
        serviceTypes={data.service_type_distribution}
        suffix="YTD"
      />
      <PackageDistributionCharts data={data.package_distribution} />
      <CustomerProfileCharts data={data.customer_profile} />
      <section className="grid gap-4 lg:grid-cols-2">
        <DistributionDoughnutChart rows={data.customer_loyalty} title="Customer Royalty, YTD" valueType="sessions-revenue" />
        <DistributionDoughnutChart rows={data.referral_sources} title="Client Sources, YTD" valueType="sessions-revenue" />
      </section>
    </>
  );
}

function CollapsibleSection({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between rounded-xl border border-brand-border bg-white px-5 py-4 shadow-card hover:bg-brand-surface/40 hover:shadow-md active:scale-[0.99] transition duration-200 focus:outline-none"
      >
        <span className="text-lg font-black text-brand-primary tracking-wide">{title}</span>
        <div className={`rounded-lg p-1.5 transition-all duration-200 ${isOpen ? 'bg-brand-primary/10 text-brand-primary' : 'bg-slate-100 text-slate-500'}`}>
          <ChevronDown
            className={`h-5 w-5 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
          />
        </div>
      </button>
      <div className={`transition-all duration-300 ease-in-out ${isOpen ? 'block opacity-100' : 'hidden opacity-0'}`}>
        <div className="space-y-4">
          {children}
        </div>
      </div>
    </div>
  );
}

const INSIGHTS_TABS = [
  { id: 'trends', label: 'Overview & Trends', icon: BarChart3 },
  { id: 'sources', label: 'Source Insights', icon: Tag },
  { id: 'clients', label: 'Clients & Demographics', icon: Users },
  { id: 'locations', label: 'Locations', icon: Building2 },
  { id: 'services', label: 'Services & Segments', icon: ClipboardList },
];

function InsightsView({ path }: { path: string }) {
  const { data, error, loading } = useResource<PerformanceInsights>(path);
  const [activeTab, setActiveTab] = useState('trends');

  if (loading) return <LoadingPanel />;
  if (error || !data) return <ApiState error={error} />;

  return (
    <div className="space-y-6">
      {/* Top Stat Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard icon={CircleDollarSign} label="Total service revenue" value={money(data.kpis.revenue)} />
        <MetricCard icon={Gauge} label="Total sessions sold" value={number(data.kpis.sessions)} />
        <MetricCard icon={Users} label="Unique clients" value={number(data.kpis.clients)} />
        <MetricCard icon={BarChart3} label="Avg revenue/session" value={money(data.kpis.avg_revenue_per_session)} />
        <MetricCard icon={UserRoundCheck} label="Avg spend/client" value={money(data.kpis.avg_spend_per_client)} />
        
        <MetricCard icon={Gauge} label="Avg sessions/client" value={number(data.kpis.avg_sessions_per_client, 2)} />
        <MetricCard icon={Tag} label="Top source category" value={data.kpis.top_source_category} />
        <MetricCard icon={ClipboardList} label="Top service category" value={data.kpis.top_service_category} />
        <MetricCard icon={Users} label="Highest-spending age" value={data.kpis.highest_spending_age_group} />
        <MetricCard icon={Building2} label="Highest-spending location" value={data.kpis.highest_spending_location} />
      </section>

      {/* Segmented Tab Navigation Bar */}
      <div className="flex border border-brand-border bg-white p-1 rounded-xl shadow-card gap-1 overflow-x-auto select-none">
        {INSIGHTS_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none ${
                isActive
                  ? 'bg-brand-primary text-white shadow-md'
                  : 'text-slate-500 hover:text-brand-primary hover:bg-brand-surface/60'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div className="mt-4 transition-all duration-200">
        {activeTab === 'trends' && (
          <InsightsChartGrid>
            <InsightStackedChart data={data.sales_by_service} title="Sales by Service Category" unit="money" />
            <InsightStackedChart data={data.volume_by_service} title="Volume by Service Category" unit="number" />
            <InsightStackedChart data={data.client_type_distribution || { labels: [], series: [] }} title="Monthly Paid Clients" unit="number" colorMap={CLIENT_TYPE_COLORS} />
            <InsightDoughnutChart colorMap={CLIENT_TYPE_COLORS} rows={data.client_type_spending_distribution} title="Sales by Client Type" valueKey="revenue" />
            <InsightLineChart colorMap={CLIENT_TYPE_COLORS} data={data.client_type_spending_trend || { labels: [], series: [] }} title="Average Spending by Client Type" unit="money" />
          </InsightsChartGrid>
        )}

        {activeTab === 'sources' && (
          <InsightsChartGrid>
            <InsightDoughnutChart rows={data.source_category_distribution} title="Source Category Distribution" valueKey="revenue" />
            <InsightDoughnutChart rows={data.source_detail_distribution} title="Source Detail Distribution" valueKey="revenue" />
            <SourceQualityBubbleChart rows={data.source_quality} />
            <InsightRankedBar colorMap={SOURCE_CATEGORY_COLORS} rows={data.source_category_distribution} title="Source Category Efficiency Ranking" valueKey="avg_spend_per_client" unit="money" />
            <InsightStackedChart colorMap={CLIENT_TYPE_COLORS} data={data.client_type_by_source_category} title="New vs Existing Clients by Source Category" unit="number" />
          </InsightsChartGrid>
        )}

        {activeTab === 'clients' && (
          <InsightsChartGrid>
            <InsightRankedBar colorMap={AGE_GROUP_COLORS} rows={data.age_group_performance} title="Average Spending by Age Group" valueKey="avg_spend_per_client" unit="money" />
            <InsightHeatmapPanel data={data.age_source_heatmap} title="Age Group x Source Category" />
            <InsightHeatmapPanel data={data.age_service_heatmap} title="Age Group x Service Category" />
          </InsightsChartGrid>
        )}

        {activeTab === 'locations' && (
          <InsightsChartGrid>
            <InsightRankedBar rows={data.location_performance} title="Location Performance Comparison" valueKey="avg_spend_per_client" unit="money" />
            <InsightLineChart data={data.revenue_by_location_trend} title="Revenue by Location Trend" unit="money" />
            <InsightRankedBar rows={data.location_performance} title="Location Revenue per Session" valueKey="revenue_per_session" unit="money" />
            <InsightHeatmapPanel data={data.location_age_heatmap} title="Location x Age Group" />
            <InsightHeatmapPanel data={data.location_source_heatmap} title="Location x Source Category" />
            <InsightHeatmapPanel data={data.location_service_heatmap} title="Location x Service Category" />
            <InsightStackedChart data={data.service_mix_by_location} title="Service Mix by Location" unit="percent" />
          </InsightsChartGrid>
        )}

        {activeTab === 'services' && (
          <div className="space-y-6">
            <InsightsChartGrid>
              <InsightRankedBar rows={data.service_category_performance} title="Service Category Efficiency Ranking" valueKey="revenue_per_session" unit="money" />
              <InsightHeatmapPanel data={data.service_source_heatmap} title="Source Category x Service Category" />
            </InsightsChartGrid>
            <InsightSegmentTable rows={data.segment_rows} />
          </div>
        )}
      </div>
    </div>
  );
}

function InsightsChartGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {children}
    </div>
  );
}

function InsightStackedChart({ data, title, unit, colorMap }: { data: InsightStackedSeries; title: string; unit: 'money' | 'number' | 'percent'; colorMap?: Record<string, string> }) {
  const valueFormat = unit === 'money'
    ? money
    : unit === 'percent'
    ? (value: number) => `${number(value, 1)}%`
    : (value: number) => number(value);

  const chartSeries = useMemo(() => {
    if (unit !== 'percent' || !data.labels.length) return data.series;
    const totals = data.labels.map((_, i) =>
      data.series.reduce((sum, s) => sum + (s.values[i] || 0), 0)
    );
    return data.series.map(s => ({
      ...s,
      values: s.values.map((val, i) => {
        const t = totals[i];
        return t > 0 ? Math.round((val / t) * 100) : 0;
      }),
    }));
  }, [data, unit]);

  const chartData = {
    labels: data.labels.map(insightAxisLabel),
    datasets: chartSeries.map((series, index) => ({
      label: series.label,
      data: series.values,
      backgroundColor: distributionColor(series.label, index, colorMap || AGE_GROUP_COLORS),
      borderRadius: 3,
      stack: 'insight',
    })),
  };
  const options = {
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { boxHeight: 10, boxWidth: 12, font: { weight: 'bold' as const }, usePointStyle: true },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            return `${context.dataset.label}: ${valueFormat(Number(context.raw) || 0)}`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      x: { stacked: true, grid: { display: false } },
      y: {
        stacked: true,
        beginAtZero: true,
        ticks: {
          callback(value: string | number) {
            return unit === 'money'
              ? compactMoney(Number(value))
              : unit === 'percent'
              ? `${value}%`
              : number(Number(value));
          },
        },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {data.labels.length ? (
        <div className="mt-3 h-[320px]">
          <Chart type="bar" data={chartData} options={options} />
        </div>
      ) : (
        <EmptyRows label="No service data in this period." />
      )}
    </article>
  );
}

function InsightLineChart({
  data,
  title,
  unit,
  colorMap,
}: {
  data: InsightStackedSeries;
  title: string;
  unit: 'money' | 'number' | 'percent';
  colorMap?: Record<string, string>;
}) {
  const valueFormat = unit === 'money'
    ? money
    : unit === 'percent'
    ? (value: number) => `${number(value, 1)}%`
    : (value: number) => number(value);

  const chartData = {
    labels: data.labels.map(insightAxisLabel),
    datasets: data.series.map((series, index) => {
      const color = distributionColor(series.label, index, colorMap || AGE_GROUP_COLORS);
      return {
        type: 'line' as const,
        label: series.label,
        data: series.values,
        borderColor: color,
        backgroundColor: color + '1A',
        fill: false,
        tension: 0.15,
        borderWidth: 2.5,
        pointBackgroundColor: color,
        pointHoverRadius: 6,
      };
    }),
  };

  const options = {
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { boxHeight: 10, boxWidth: 12, font: { weight: 'bold' as const }, usePointStyle: true },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            return `${context.dataset.label}: ${valueFormat(Number(context.raw) || 0)}`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        ticks: {
          callback(value: string | number) {
            return unit === 'money' ? compactMoney(Number(value)) : number(Number(value));
          },
        },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {data.labels.length ? (
        <div className="mt-3 h-[320px]">
          <Chart type="line" data={chartData} options={options as any} />
        </div>
      ) : (
        <EmptyRows label="No data in this period." />
      )}
    </article>
  );
}

function InsightDoughnutChart({
  colorMap,
  rows,
  title,
  valueKey: initialValueKey = 'revenue',
}: {
  colorMap?: Record<string, string>;
  rows: InsightMetricRow[];
  title: string;
  valueKey?: 'revenue' | 'sessions' | 'clients';
}) {
  const [metricKey, setMetricKey] = useState(initialValueKey);
  const chartRows = rows.filter(row => Number(row[metricKey]) > 0).slice(0, 10);
  const total = chartRows.reduce((sum, row) => sum + Number(row[metricKey]), 0);

  const sliceLabelsPlugin = {
    id: 'sliceLabels',
    afterDatasetsDraw(chart: any) {
      const { ctx } = chart;
      ctx.save();
      chart.data.datasets.forEach((dataset: any, datasetIndex: number) => {
        const meta = chart.getDatasetMeta(datasetIndex);
        if (!meta.visible) return;
        meta.data.forEach((element: any, index: number) => {
          const value = dataset.data[index];
          if (!value || value < (total * 0.05)) return;

          const { x, y, startAngle, endAngle, outerRadius, innerRadius } = element;
          const middleAngle = startAngle + (endAngle - startAngle) / 2;
          const avgRadius = innerRadius + (outerRadius - innerRadius) * 0.58;
          const labelX = x + Math.cos(middleAngle) * avgRadius;
          const labelY = y + Math.sin(middleAngle) * avgRadius;

          const color = Array.isArray(dataset.backgroundColor)
            ? dataset.backgroundColor[index]
            : dataset.backgroundColor;
          const isDark = isColorDark(String(color));
          ctx.fillStyle = isDark ? '#FFFFFF' : '#2C2A4A';

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const pct = safeChartPercent(value, total);
          const labelText = percent(pct);

          ctx.font = 'bold 10px Inter, sans-serif';
          ctx.fillText(labelText, labelX, labelY);
        });
      });
      ctx.restore();
    }
  };

  const chartData = {
    labels: chartRows.map(row => row.label),
    datasets: [{
      data: chartRows.map(row => Number(row[metricKey])),
      backgroundColor: chartRows.map((row, index) => distributionColor(row.label, index, colorMap)),
      borderColor: '#FFFFFF',
      borderWidth: 3,
      hoverOffset: 6,
    }],
  };
  const options = {
    cutout: '52%',
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { boxHeight: 12, boxWidth: 12, color: '#2C2A4A', font: { weight: 'bold' as const }, usePointStyle: true },
        position: 'right' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const value = Number(context.raw) || 0;
            const formatted = metricKey === 'revenue' ? money(value) : number(value);
            return `${context.label}: ${formatted} (${percent(safeChartPercent(value, total))})`;
          },
        },
      },
    },
    responsive: true,
  };

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-lg font-black text-brand-primary">{title}</h3>
        <div className="flex rounded-lg border border-brand-border bg-brand-surface p-0.5 w-fit shrink-0">
          <button
            type="button"
            onClick={() => setMetricKey('revenue')}
            className={`rounded-md px-3 py-1 text-xs font-black transition-all ${
              metricKey === 'revenue' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-500 hover:text-brand-primary'
            }`}
          >
            Revenue
          </button>
          <button
            type="button"
            onClick={() => setMetricKey('sessions')}
            className={`rounded-md px-3 py-1 text-xs font-black transition-all ${
              metricKey === 'sessions' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-500 hover:text-brand-primary'
            }`}
          >
            Sessions
          </button>
        </div>
      </div>
      {chartRows.length ? (
        <div className="mt-3 h-[290px]">
          <Chart type="doughnut" data={chartData} options={options} plugins={[sliceLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No source data in this period." />
      )}
    </article>
  );
}

function InsightRankedBar({
  colorMap,
  rows,
  title,
  unit,
  valueKey,
}: {
  colorMap?: Record<string, string>;
  rows: InsightMetricRow[];
  title: string;
  unit: 'money' | 'number';
  valueKey: keyof Pick<InsightMetricRow, 'revenue' | 'sessions' | 'clients' | 'avg_spend_per_client' | 'revenue_per_session' | 'sessions_per_client'>;
}) {
  const chartRows = [...rows].filter(row => Number(row[valueKey]) > 0).sort((a, b) => Number(b[valueKey]) - Number(a[valueKey])).slice(0, 10);
  const max = Math.max(...chartRows.map(row => Number(row[valueKey])), 1);
  const valueLabel = unit === 'money' ? money : (value: number) => number(value);

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      <div className="mt-4 grid gap-3">
        {chartRows.length ? chartRows.map((row, index) => {
          const value = Number(row[valueKey]) || 0;
          const percentage = Math.max((value / max) * 100, 8);
          const bgColor = distributionColor(row.label, index, colorMap);
          const isDark = isColorDark(bgColor);
          const textColorClass = isDark ? 'text-white' : 'text-brand-blackberry';
          return (
            <div className="grid gap-2 md:grid-cols-[150px_1fr_auto] items-center" key={row.label}>
              <p className="truncate text-sm font-black">{row.label}</p>
              <div className="relative h-9 rounded-lg bg-brand-surface flex items-center w-full">
                <div
                  className="h-full rounded-l-lg transition-all duration-300"
                  style={{
                    backgroundColor: bgColor,
                    width: `${percentage}%`,
                    borderRadius: percentage >= 98 ? '0.5rem' : '0.5rem 0 0 0.5rem',
                  }}
                />
                {percentage >= 18 ? (
                  <span
                    className={`absolute left-3 text-xs font-black select-none pointer-events-none ${textColorClass}`}
                  >
                    {valueLabel(value)}
                  </span>
                ) : (
                  <span
                    className="absolute text-xs font-black text-brand-blackberry select-none pointer-events-none"
                    style={{ left: `calc(${percentage}% + 8px)` }}
                  >
                    {valueLabel(value)}
                  </span>
                )}
              </div>
              <p className="text-sm font-bold text-slate-500">{number(row.clients)} clients</p>
            </div>
          );
        }) : <EmptyRows label="No ranked data in this period." />}
      </div>
    </article>
  );
}

function InsightHeatmapPanel({ data, title }: { data: InsightHeatmap; title: string }) {
  const [metric, setMetric] = useState<'revenue' | 'sessions' | 'clients' | 'avg_spend_per_client'>('revenue');
  const cellMap = new Map(data.cells.map(cell => [`${cell.row}|||${cell.column}`, cell]));
  const max = Math.max(...data.cells.map(cell => Number(cell[metric]) || 0), 1);

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-col gap-3">
        <h3 className="text-lg font-black text-brand-primary">{title}</h3>
        <div className="flex w-fit rounded-lg border border-brand-border bg-brand-surface p-0.5">
          {[
            { label: 'Revenue', value: 'revenue' },
            { label: 'Sessions', value: 'sessions' },
            { label: 'Clients', value: 'clients' },
            { label: 'Avg spend', value: 'avg_spend_per_client' },
          ].map(option => (
            <button
              className={`rounded-md px-2.5 py-1 text-[11px] font-black ${metric === option.value ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-500'}`}
              key={option.value}
              onClick={() => setMetric(option.value as typeof metric)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {data.rows.length && data.columns.length ? (
        <div className="mt-4 overflow-x-auto">
          <div className="min-w-[480px]">
            <div className="grid gap-1" style={{ gridTemplateColumns: `110px repeat(${data.columns.length}, minmax(65px, 1fr))` }}>
              <div />
              {data.columns.map(column => <div className="truncate text-center text-[11px] font-black uppercase text-slate-500" key={column}>{column}</div>)}
              {data.rows.map(row => (
                <div className="contents" key={row}>
                  <div className="truncate text-sm font-black text-slate-700">{row}</div>
                  {data.columns.map(column => {
                    const cell = cellMap.get(`${row}|||${column}`);
                    const value = cell ? Number(cell[metric]) || 0 : 0;
                    const alpha = value ? 0.12 + (value / max) * 0.78 : 0;
                    const display = metric === 'revenue' || metric === 'avg_spend_per_client'
                      ? new Intl.NumberFormat('en-US', {
                          compactDisplay: 'short',
                          maximumFractionDigits: 0,
                          notation: 'compact',
                        }).format(value || 0)
                      : number(value, 0);
                    const isDarkCell = value && alpha > 0.45;
                    const textColorClass = value
                      ? (isDarkCell ? 'text-white' : 'text-brand-primary')
                      : 'text-slate-300';
                    const borderClass = value ? 'border-brand-primary/20' : 'border-slate-100';
                    return (
                      <div
                        className={`flex h-11 items-center justify-center rounded border text-xs font-black ${borderClass} ${textColorClass}`}
                        key={column}
                        style={value ? { backgroundColor: `rgba(0, 51, 153, ${alpha})` } : undefined}
                        title={`${row} / ${column}: ${display}`}
                      >
                        {value ? display : '-'}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <EmptyRows label="No heatmap data in this period." />
      )}
    </article>
  );
}

function SourceQualityBubbleChart({ rows }: { rows: PerformanceInsights['source_quality'] }) {
  const categories = [...new Set(rows.map(row => row.source_category))];
  const maxRevenue = Math.max(...rows.map(row => row.revenue), 1);
  const chartData = {
    datasets: categories.map((category, index) => ({
      label: category,
      data: rows
        .filter(row => row.source_category === category)
        .map(row => ({
          x: row.clients,
          y: row.avg_spend_per_client,
          r: Math.max(5, Math.min(22, (row.revenue / maxRevenue) * 22)),
          label: row.label,
          revenue: row.revenue,
        })),
      backgroundColor: distributionColor(category, index),
    })),
  };
  const options = {
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { boxHeight: 10, boxWidth: 12, font: { weight: 'bold' as const }, usePointStyle: true },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const raw = context.raw || {};
            return `${raw.label}: ${number(raw.x)} clients, ${money(raw.y)} avg spend, ${money(raw.revenue)} revenue`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      x: {
        beginAtZero: true,
        title: { display: true, text: 'Unique clients' },
      },
      y: {
        beginAtZero: true,
        ticks: {
          callback(value: string | number) {
            return compactMoney(Number(value));
          },
        },
        title: { display: true, text: 'Avg spend per client' },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">Source Quality</h3>
      {rows.length ? (
        <div className="mt-3 h-[320px]">
          <Chart type="bubble" data={chartData} options={options} />
        </div>
      ) : (
        <EmptyRows label="No source quality data in this period." />
      )}
    </article>
  );
}

function InsightSegmentTable({ rows }: { rows: PerformanceInsights['segment_rows'] }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [sortBy, setSortBy] = useState<string>('revenue');
  const [sortOrder, setSortOrder] = useState<string>('desc');

  const headers = [
    { label: 'Source category', key: 'source_category' },
    { label: 'Source detail', key: 'source_detail' },
    { label: 'Location', key: 'location' },
    { label: 'Service', key: 'service_category' },
    { label: 'Age', key: 'age_group' },
    { label: 'Revenue', key: 'revenue' },
    { label: 'Sessions', key: 'sessions' },
    { label: 'Clients', key: 'clients' },
    { label: 'Avg spend/client', key: 'avg_spend_per_client' },
    { label: 'Revenue/session', key: 'revenue_per_session' },
    { label: 'Sessions/client', key: 'sessions_per_client' },
  ];

  const handleHeaderClick = (key: string) => {
    if (sortBy === key) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortOrder('desc');
    }
  };

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const aVal = a[sortBy as keyof typeof a];
      const bVal = b[sortBy as keyof typeof b];

      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortOrder === 'asc'
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      }

      const valA = Number(aVal) || 0;
      const valB = Number(bVal) || 0;
      return sortOrder === 'asc' ? valA - valB : valB - valA;
    });
  }, [rows, sortBy, sortOrder]);

  return (
    <section className="surface-panel overflow-hidden">
      <div className="border-b border-brand-border p-4 flex items-center justify-between bg-white">
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-black text-brand-primary">Client Segment Detail</h3>
          <span className="text-xs text-slate-500 font-bold">({rows.length} segments)</span>
        </div>
        <div>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-2 text-slate-500 hover:text-brand-primary hover:bg-slate-50 rounded-xl transition duration-150 border border-brand-border flex items-center justify-center gap-1.5 text-xs font-bold min-h-[42px]"
            title={isCollapsed ? 'Show Table' : 'Hide Table'}
          >
            {isCollapsed ? 'Show Table' : 'Hide Table'}
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isCollapsed ? '' : 'rotate-180'}`} />
          </button>
        </div>
      </div>
      {!isCollapsed && (
        <>
          {sortedRows.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-brand-surface text-xs font-black uppercase text-slate-500">
                  <tr>
                    {headers.map(h => {
                      const isActive = sortBy === h.key;
                      return (
                        <th key={h.key} className="px-4 py-3 select-none">
                          <button
                            type="button"
                            onClick={() => handleHeaderClick(h.key)}
                            className="group flex items-center gap-1 hover:text-brand-primary text-xs font-black uppercase tracking-wider transition-colors duration-150 focus:outline-none"
                          >
                            <span>{h.label}</span>
                            <span className="flex items-center shrink-0">
                              {isActive ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp className="h-3.5 w-3.5 text-brand-primary" />
                                ) : (
                                  <ArrowDown className="h-3.5 w-3.5 text-brand-primary" />
                                )
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
                              )}
                            </span>
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row, index) => (
                    <tr className="border-t border-brand-border hover:bg-brand-surface/30 transition-colors" key={`${row.source_category}-${row.source_detail}-${row.location}-${row.service_category}-${row.age_group}-${index}`}>
                      <td className="px-4 py-3 font-black">{row.source_category}</td>
                      <td className="px-4 py-3">{row.source_detail}</td>
                      <td className="px-4 py-3">{row.location}</td>
                      <td className="px-4 py-3">{row.service_category}</td>
                      <td className="px-4 py-3">{row.age_group}</td>
                      <td className="px-4 py-3 font-black text-brand-primary">{money(row.revenue)}</td>
                      <td className="px-4 py-3">{number(row.sessions)}</td>
                      <td className="px-4 py-3">{number(row.clients)}</td>
                      <td className="px-4 py-3">{money(row.avg_spend_per_client)}</td>
                      <td className="px-4 py-3">{money(row.revenue_per_session)}</td>
                      <td className="px-4 py-3">{number(row.sessions_per_client, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4">
              <EmptyRows label="No segment rows in this period." />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function CustomerProfileCharts({
  data,
}: {
  data: PerformanceOverview['customer_profile'];
}) {
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <DistributionDoughnutChart colorMap={AGE_GROUP_COLORS} rows={data.last_fy} title="Customer Profile by Age, Full Last Year" valueType="sessions-revenue" />
      <DistributionDoughnutChart colorMap={AGE_GROUP_COLORS} rows={data.ytd} title="Customer Profile by Age, YTD" valueType="sessions-revenue" />
    </section>
  );
}

function ServiceMixCharts({
  serviceCategories,
  serviceTypes,
  suffix,
}: {
  serviceCategories: DistributionMetric[];
  serviceTypes: DistributionMetric[];
  suffix: 'YTD' | 'MTD';
}) {
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <DistributionDoughnutChart fallbackColors={Object.values(PACKAGE_DISTRIBUTION_COLORS)} rows={serviceTypes} title={`Service Type Distribution, ${suffix}`} valueType="sessions-revenue" />
      <DistributionDoughnutChart fallbackColors={Object.values(PACKAGE_DISTRIBUTION_COLORS)} rows={serviceCategories} title={`Service Category Distribution, ${suffix}`} valueType="sessions-revenue" />
    </section>
  );
}

function PackageDistributionCharts({
  data,
}: {
  data: PerformanceOverview['package_distribution'];
}) {
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <DistributionDoughnutChart colorMap={PACKAGE_DISTRIBUTION_COLORS} rows={data.last_fy} title="Package Distribution, Full Last Year" valueType="sessions-revenue" />
      <DistributionDoughnutChart colorMap={PACKAGE_DISTRIBUTION_COLORS} rows={data.ytd} title="Package Distribution, YTD" valueType="sessions-revenue" />
    </section>
  );
}

function DistributionDoughnutChart({
  colorMap,
  fallbackColors,
  rows,
  title,
  valueType = 'sessions',
  pctOnly = false,
}: {
  colorMap?: Record<string, string>;
  fallbackColors?: string[];
  rows: DistributionMetric[];
  title: string;
  valueType?: 'sessions' | 'amount' | 'sessions-revenue';
  pctOnly?: boolean;
}) {
  const chartRows = rows.filter(row => row.value > 0);
  const total = chartRows.reduce((sum, row) => sum + row.value, 0);

  const sliceLabelsPlugin = {
    id: 'sliceLabels',
    afterDatasetsDraw(chart: any) {
      const { ctx } = chart;
      ctx.save();
      chart.data.datasets.forEach((dataset: any, datasetIndex: number) => {
        const meta = chart.getDatasetMeta(datasetIndex);
        if (!meta.visible) return;
        meta.data.forEach((element: any, index: number) => {
          const value = dataset.data[index];
          if (!value || value < (total * 0.05)) return; // Avoid crowding very small slices (under 5%)
          
          const { x, y, startAngle, endAngle, outerRadius, innerRadius } = element;
          const middleAngle = startAngle + (endAngle - startAngle) / 2;
          const avgRadius = innerRadius + (outerRadius - innerRadius) * 0.58;
          const labelX = x + Math.cos(middleAngle) * avgRadius;
          const labelY = y + Math.sin(middleAngle) * avgRadius;
          
          const color = Array.isArray(dataset.backgroundColor)
            ? dataset.backgroundColor[index]
            : dataset.backgroundColor;
          const isDark = isColorDark(String(color));
          ctx.fillStyle = isDark ? '#FFFFFF' : '#2C2A4A';

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          
          const pct = safeChartPercent(value, total);
          const formattedPct = percent(pct);
          const labelText = pctOnly
            ? formattedPct
            : valueType === 'amount'
              ? `${money(value)} (${formattedPct})`
              : `${number(value)} (${formattedPct})`;

          ctx.font = 'bold 10px Inter, sans-serif';
          ctx.fillText(labelText, labelX, labelY);
        });
      });
      ctx.restore();
    }
  };

  const data = {
    labels: chartRows.map(row => row.label),
    datasets: [
      {
        data: chartRows.map(row => row.value),
        backgroundColor: chartRows.map((row, index) => distributionColor(row.label, index, colorMap, fallbackColors)),
        borderColor: '#FFFFFF',
        borderWidth: 3,
        hoverOffset: 6,
      },
    ],
  };
  const options = {
    cutout: '52%',
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          boxHeight: 12,
          boxWidth: 12,
          color: '#2C2A4A',
          font: { weight: 'bold' as const },
          usePointStyle: true,
        },
        position: 'right' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const value = Number(context.raw) || 0;
            const pct = percent(safeChartPercent(value, total));
            const row = chartRows[context.dataIndex];
            if (valueType === 'sessions-revenue') {
              const revStr = row && 'revenue' in row && row.revenue !== undefined
                ? ` - ${money(row.revenue)}`
                : '';
              return `${context.label}: ${number(value)} sessions sold (${pct})${revStr}`;
            }
            if (valueType === 'amount') {
              const sessionsStr = row && 'sessions' in row && row.sessions !== undefined
                ? ` - ${number(row.sessions)} sessions sold`
                : '';
              return `${context.label}: ${money(value)} (${pct})${sessionsStr}`;
            }
            return `${context.label}: ${number(value)} sessions sold (${pct})`;
          },
        },
      },
    },
    responsive: true,
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {chartRows.length ? (
        <div className="mt-3 h-[290px]">
          <Chart type="doughnut" data={data} options={options} plugins={[sliceLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No distribution data in this period." />
      )}
    </article>
  );
}

function MonthlyPerformanceCharts({ rows }: { rows: MonthlyMetric[] }) {
  return (
    <div className="space-y-4">
      <section className="grid gap-4 lg:grid-cols-2">
        <MonthlyMixedChart
          actualKey="revenue"
          actualLabel="Actual Revenue"
          percentKey="revenue_target_achieved"
          rows={rows}
          targetKey="target_revenue"
          targetLabel="Target Revenue"
          title="Monthly Performance - Gross Revenue"
          unit="money"
        />
        <MonthlyMixedChart
          actualKey="sessions_sold"
          actualLabel="# Actual Sessions"
          percentKey="sessions_target_achieved"
          rows={rows}
          targetKey="target_sessions"
          targetLabel="# Target Sessions"
          title="Monthly Performance - # Sessions"
          unit="number"
        />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <MonthlyAveragePriceChart rows={rows} target={92} />
        <CumulativeYtdPacingChart rows={rows} />
      </section>
    </div>
  );
}

function MonthlyAveragePriceChart({ rows, target = 92 }: { rows: MonthlyMetric[]; target?: number }) {
  const chartRows = rows.filter(row => row.sessions_sold > 0);
  const labels = chartRows.map(row => formatMonth(row.month));

  const data = {
    labels,
    datasets: [
      {
        type: 'line' as const,
        label: 'Actual Price per Session',
        data: chartRows.map(row => row.revenue / row.sessions_sold),
        borderColor: '#003399',
        backgroundColor: 'rgba(0, 51, 153, 0.05)',
        fill: true,
        tension: 0.15,
        borderWidth: 2.5,
        pointBackgroundColor: '#003399',
        pointHoverRadius: 6,
      },
      {
        type: 'line' as const,
        label: `Target (RM ${target})`,
        data: chartRows.map(() => target),
        borderColor: '#907AD6',
        borderDash: [5, 5],
        fill: false,
        pointRadius: 0,
        borderWidth: 2,
      },
    ],
  };

  const options = {
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { boxHeight: 10, boxWidth: 12, font: { weight: 'bold' as const }, usePointStyle: true },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const val = Number(context.raw) || 0;
            if (context.datasetIndex === 0) {
              const variance = ((val - target) / target) * 100;
              const varianceStr = `${variance >= 0 ? '+' : ''}${variance.toFixed(1)}%`;
              return `Actual: ${money(val)} (${varianceStr} vs target)`;
            }
            return `Target: ${money(val)}`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        ticks: {
          callback(value: any) {
            return `RM ${value}`;
          },
        },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">Average Price per Session vs Target</h3>
      {chartRows.length ? (
        <div className="mt-3 h-[290px]">
          <Chart type="line" data={data} options={options} />
        </div>
      ) : (
        <EmptyRows label="No session data in this period." />
      )}
    </article>
  );
}

function CumulativeYtdPacingChart({ rows }: { rows: MonthlyMetric[] }) {
  const [mode, setMode] = useState<'revenue' | 'sessions'>('revenue');
  const chartRows = rows.filter(row => row.revenue > 0 || row.sessions_sold > 0);
  const labels = chartRows.map(row => formatMonth(row.month));

  const cumulativeData = useMemo(() => {
    let runningActual = 0;
    let runningTarget = 0;

    return chartRows.map(row => {
      const actualVal = mode === 'revenue' ? row.revenue : row.sessions_sold;
      const targetVal = mode === 'revenue' ? row.target_revenue : row.target_sessions;

      runningActual += actualVal;
      runningTarget += targetVal;

      return {
        actual: runningActual,
        target: runningTarget,
      };
    });
  }, [chartRows, mode]);

  const valueFormat = mode === 'revenue' ? money : (value: number) => number(value);

  const data = {
    labels,
    datasets: [
      {
        type: 'line' as const,
        label: mode === 'revenue' ? 'Cumulative Actual Revenue' : 'Cumulative Actual Sessions',
        data: cumulativeData.map(d => d.actual),
        borderColor: '#003399',
        backgroundColor: 'rgba(0, 51, 153, 0.05)',
        fill: true,
        tension: 0.15,
        borderWidth: 2.5,
        pointBackgroundColor: '#003399',
        pointHoverRadius: 6,
      },
      {
        type: 'line' as const,
        label: mode === 'revenue' ? 'Cumulative Target Revenue' : 'Cumulative Target Sessions',
        data: cumulativeData.map(d => d.target),
        borderColor: '#907AD6',
        borderDash: [5, 5],
        fill: false,
        pointRadius: 0,
        borderWidth: 2,
      },
    ],
  };

  const options = {
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { boxHeight: 10, boxWidth: 12, font: { weight: 'bold' as const }, usePointStyle: true },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const val = Number(context.raw) || 0;
            const targetVal = cumulativeData[context.dataIndex]?.target || 0;
            if (context.datasetIndex === 0) {
              const variance = targetVal > 0 ? ((val - targetVal) / targetVal) * 100 : 0;
              const varianceStr = `${variance >= 0 ? '+' : ''}${variance.toFixed(1)}%`;
              return `Actual: ${valueFormat(val)} (${varianceStr} vs target)`;
            }
            return `Target: ${valueFormat(val)}`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      x: { grid: { display: false } },
      y: {
        beginAtZero: true,
        ticks: {
          callback(value: any) {
            return mode === 'revenue' ? compactMoney(Number(value)) : number(Number(value));
          },
        },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-lg font-black text-brand-primary">Cumulative YTD Pacing</h3>
        <div className="flex rounded-lg border border-brand-border bg-brand-surface p-0.5 w-fit shrink-0">
          <button
            type="button"
            onClick={() => setMode('revenue')}
            className={`rounded-md px-3 py-1 text-xs font-black transition-all ${
              mode === 'revenue' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-500 hover:text-brand-primary'
            }`}
          >
            Revenue
          </button>
          <button
            type="button"
            onClick={() => setMode('sessions')}
            className={`rounded-md px-3 py-1 text-xs font-black transition-all ${
              mode === 'sessions' ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-500 hover:text-brand-primary'
            }`}
          >
            Sessions
          </button>
        </div>
      </div>
      {chartRows.length ? (
        <div className="mt-3 h-[290px]">
          <Chart type="line" data={data} options={options} />
        </div>
      ) : (
        <EmptyRows label="No performance data in this period." />
      )}
    </article>
  );
}

function MonthlyMixedChart({
  actualKey,
  actualLabel,
  percentKey,
  rows,
  targetKey,
  targetLabel,
  title,
  unit,
}: {
  actualKey: keyof MonthlyMetric;
  actualLabel: string;
  percentKey: keyof MonthlyMetric;
  rows: MonthlyMetric[];
  targetKey: keyof MonthlyMetric;
  targetLabel: string;
  title: string;
  unit: 'money' | 'number';
}) {
  const chartRows = rows.filter(row => Number(row[actualKey]) || Number(row[targetKey]));
  const labels = chartRows.map(row => formatMonth(row.month));
  const valueFormat = unit === 'money' ? money : (value: number) => number(value);

  const monthlyLabelsPlugin = {
    id: 'monthlyLabels',
    afterDatasetsDraw(chart: any) {
      const { ctx } = chart;
      ctx.save();
      const datasetIndex = 2;
      const dataset = chart.data.datasets[datasetIndex];
      if (!dataset) return;
      const meta = chart.getDatasetMeta(datasetIndex);
      if (!meta.visible) return;
      meta.data.forEach((element: any, index: number) => {
        const value = dataset.data[index];
        if (value === undefined || value === null || Number(value) === 0) return;
        const { x, y } = element;
        ctx.fillStyle = '#F04E23';
        ctx.font = 'bold 10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(percent(Number(value)), x, y - 6);
      });
      ctx.restore();
    }
  };

  const data = {
    labels,
    datasets: [
      {
        type: 'bar' as const,
        label: actualLabel,
        data: chartRows.map(row => Number(row[actualKey]) || 0),
        backgroundColor: '#003399',
        borderRadius: 4,
        yAxisID: 'value',
      },
      {
        type: 'bar' as const,
        label: targetLabel,
        data: chartRows.map(row => Number(row[targetKey]) || 0),
        backgroundColor: '#907AD6',
        borderRadius: 4,
        yAxisID: 'value',
      },
      {
        type: 'line' as const,
        label: '% Target Achieved',
        data: chartRows.map(row => Number(row[percentKey]) || 0),
        borderColor: '#F04E23',
        backgroundColor: '#F04E23',
        pointBackgroundColor: '#F04E23',
        pointBorderColor: '#F04E23',
        pointRadius: 4,
        pointHoverRadius: 6,
        showLine: false,
        yAxisID: 'percent',
      },
    ],
  };
  const options = {
    maintainAspectRatio: false,
    layout: {
      padding: {
        top: 18,
      },
    },
    plugins: {
      legend: {
        align: 'center' as const,
        labels: {
          boxHeight: 10,
          boxWidth: 22,
          color: '#2C2A4A',
          font: { weight: 'bold' as const },
          usePointStyle: false,
        },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const value = Number(context.raw) || 0;
            if (context.dataset.yAxisID === 'percent') {
              return `${context.dataset.label}: ${percent(value)}`;
            }

            return `${context.dataset.label}: ${valueFormat(value)}`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      percent: {
        beginAtZero: true,
        grid: { drawOnChartArea: false },
        position: 'right' as const,
        ticks: {
          callback(value: string | number) {
            return percent(Number(value));
          },
        },
      },
      value: {
        beginAtZero: true,
        ticks: {
          callback(value: string | number) {
            return unit === 'money' ? compactMoney(Number(value)) : number(Number(value));
          },
        },
      },
      x: {
        grid: { display: false },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {chartRows.length ? (
        <div className="mt-3 h-[290px]">
          <Chart type="bar" data={data} options={options} plugins={[monthlyLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No monthly data in this period." />
      )}
    </article>
  );
}

function OtherKpisPanel({
  benchmark,
  metrics,
}: {
  benchmark: PerformanceOverview['last_fy_benchmark_averages'];
  metrics: PerformanceOverview['ytd_averages'];
}) {
  const items = [
    {
      label: 'Average price per session',
      benchmarkValue: money(benchmark.price_per_session),
      value: money(metrics.price_per_session),
      variance: benchmarkVariance(metrics.price_per_session, benchmark.price_per_session),
    },
    {
      label: 'Average # sessions per client',
      benchmarkValue: number(benchmark.sessions_per_client, 2),
      value: number(metrics.sessions_per_client, 2),
      variance: benchmarkVariance(metrics.sessions_per_client, benchmark.sessions_per_client),
    },
    {
      label: 'Average spending per client',
      benchmarkValue: money(benchmark.spending_per_client),
      value: money(metrics.spending_per_client),
      variance: benchmarkVariance(metrics.spending_per_client, benchmark.spending_per_client),
    },
    {
      label: '# purchases per client',
      benchmarkValue: number(benchmark.purchases_per_client, 2),
      value: number(metrics.purchases_per_client, 2),
      variance: benchmarkVariance(metrics.purchases_per_client, benchmark.purchases_per_client),
    },
  ];

  return (
    <section className="surface-panel p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-black uppercase text-brand-primary">Other KPIs</p>
          <h3 className="mt-1 text-lg font-black">YTD metrics vs Benchmark</h3>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {items.map(item => (
          <article className="rounded-xl border border-brand-border bg-white p-4 shadow-sm space-y-1" key={item.label}>
            <p className="text-xs font-black uppercase text-slate-400">YTD {item.label}</p>
            <p className="text-3xl font-black text-brand-blackberry">{item.value}</p>
            <p className={`text-xs font-black ${item.variance >= 0 ? 'text-clinic-green' : 'text-clinic-red'}`}>
              {signedPercent(item.variance)} vs full LY benchmark ({item.benchmarkValue})
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

type PerformanceKpiItem = {
  achievedPercent?: number;
  detail?: string;
  label: string;
  tone?: 'positive' | 'negative';
  value: string;
};

function PerformanceKpiPanel({
  icon: Icon,
  middle,
  outcomes,
  primary,
  title,
}: {
  icon: typeof Gauge;
  middle: PerformanceKpiItem[];
  outcomes: PerformanceKpiItem[];
  primary: PerformanceKpiItem;
  title: string;
}) {
  return (
    <article className="surface-panel overflow-hidden">
      <div className="flex items-center gap-3 border-b border-brand-border p-4">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-lavender/40 text-brand-primary">
          <Icon className="h-4 w-4" />
        </span>
        <h3 className="text-lg font-black">{title}</h3>
      </div>
      <div className="grid gap-px bg-brand-border md:grid-cols-[1.05fr_1.15fr_1fr]">
        <PerformanceKpiTile emphasized item={primary} />
        <div className="grid gap-px bg-brand-border">
          {middle.map(item => <PerformanceKpiTile item={item} key={item.label} />)}
        </div>
        <div className="grid gap-px bg-brand-border">
          {outcomes.map(item => <PerformanceKpiTile item={item} key={item.label} />)}
        </div>
      </div>
    </article>
  );
}

function PerformanceKpiMatrixPanel({
  bottomMiddle,
  bottomRight,
  icon: Icon,
  primary,
  title,
  topMiddle,
  topRight,
}: {
  bottomMiddle: PerformanceKpiItem;
  bottomRight: PerformanceKpiItem;
  icon: typeof Gauge;
  primary: PerformanceKpiItem;
  title: string;
  topMiddle: PerformanceKpiItem;
  topRight: PerformanceKpiItem;
}) {
  return (
    <article className="surface-panel overflow-hidden">
      <div className="flex items-center gap-3 border-b border-brand-border p-4">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-lavender/40 text-brand-primary">
          <Icon className="h-4 w-4" />
        </span>
        <h3 className="text-lg font-black">{title}</h3>
      </div>
      <div className="grid gap-px bg-brand-border md:grid-cols-[1.05fr_1fr_1fr]">
        <PerformanceKpiTile className="md:row-span-2" emphasized item={primary} />
        <PerformanceKpiTile item={topMiddle} />
        <PerformanceKpiTile item={topRight} />
        <PerformanceKpiTile item={bottomMiddle} />
        <PerformanceKpiTile item={bottomRight} />
      </div>
    </article>
  );
}

function PerformanceKpiTile({
  className = '',
  emphasized = false,
  item,
}: {
  className?: string;
  emphasized?: boolean;
  item: PerformanceKpiItem;
}) {
  return (
    <div className={`bg-white p-4 ${emphasized ? 'flex min-h-[150px] flex-col justify-center' : ''} ${className}`}>
      <p className="text-xs font-black uppercase text-slate-500">{item.label}</p>
      <p className={`${emphasized ? 'mt-3 text-3xl' : 'mt-2 text-2xl'} font-black ${kpiToneClass(item.tone)}`}>{item.value}</p>
      {item.achievedPercent !== undefined ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-black ${achievementBadgeClass(item.achievedPercent)}`}>
            {percent(item.achievedPercent)}
          </span>
          {item.detail ? <span className="text-xs font-semibold text-slate-500">{item.detail}</span> : null}
        </div>
      ) : item.detail ? (
        <p className="mt-2 text-sm font-semibold text-slate-500">{item.detail}</p>
      ) : null}
    </div>
  );
}

function DailyView({ path }: { path: string }) {
  const { data, error, loading } = useResource<DailyPerformance>(path);

  const calendarDailyData = useMemo(() => {
    if (!data) return { salesRows: [], sessionsRows: [] };

    const toDateObj = fromDateInput(data.date_range.to);
    const year = toDateObj.getFullYear();
    const month = toDateObj.getMonth();

    const calendarDates: string[] = [];
    const limitDate = toDateObj.getDate();
    for (let d = 1; d <= limitDate; d++) {
      const yyyy = year;
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      calendarDates.push(`${yyyy}-${mm}-${dd}`);
    }

    const salesMap = new Map<string, number>();
    data.sales_trend.forEach(row => {
      salesMap.set(row.date, row.value);
    });

    const sessionsMap = new Map<string, number>();
    data.sessions_trend.forEach(row => {
      sessionsMap.set(row.date, row.value);
    });

    const salesRows = calendarDates.map(dateStr => ({
      label: dateStr,
      value: salesMap.get(dateStr) || 0,
    }));

    const sessionsRows = calendarDates.map(dateStr => ({
      label: dateStr,
      value: sessionsMap.get(dateStr) || 0,
    }));

    return { salesRows, sessionsRows };
  }, [data]);

  if (loading) return <LoadingPanel />;
  if (error || !data) return <ApiState error={error} />;

  const monthDays = daysInSelectedMonth(data.date_range.to);
  const averageDailySalesTarget = monthDays ? data.sales.month_target / monthDays : 0;
  const averageDailyVolumeTarget = monthDays ? data.sessions.month_target / monthDays : 0;

  return (
    <>
      <section className="grid gap-4 xl:grid-cols-2">
        <PerformanceKpiMatrixPanel
          bottomMiddle={{
            label: 'LY MTD actual',
            value: money(data.sales.last_year_actual),
          }}
          bottomRight={{
            label: '% variance vs LY MTD actual',
            tone: data.sales.last_year_variance >= 0 ? 'positive' : 'negative',
            value: signedPercent(data.sales.last_year_variance),
          }}
          icon={CircleDollarSign}
          primary={{ label: 'MTD actual', value: money(data.sales.actual) }}
          title="Sales"
          topMiddle={{
            achievedPercent: safeChartPercent(data.sales.actual, data.sales.month_target),
            detail: 'month target achieved',
            label: 'Month target',
            value: money(data.sales.month_target),
          }}
          topRight={{
            achievedPercent: data.sales.target_achieved,
            detail: 'MTD target achieved',
            label: 'MTD target',
            value: money(data.sales.target),
          }}
        />
        <PerformanceKpiMatrixPanel
          bottomMiddle={{
            label: 'LY MTD actual # sessions',
            value: number(data.sessions.last_year_actual),
          }}
          bottomRight={{
            label: '% variance vs LY MTD actual',
            tone: data.sessions.last_year_variance >= 0 ? 'positive' : 'negative',
            value: signedPercent(data.sessions.last_year_variance),
          }}
          icon={Gauge}
          primary={{ label: 'MTD actual # sessions sold', value: number(data.sessions.actual) }}
          title="Volume"
          topMiddle={{
            achievedPercent: safeChartPercent(data.sessions.actual, data.sessions.month_target),
            detail: 'month target achieved',
            label: 'Month target # sessions',
            value: number(data.sessions.month_target),
          }}
          topRight={{
            achievedPercent: data.sessions.target_achieved,
            detail: 'MTD target achieved',
            label: 'MTD target # sessions',
            value: number(data.sessions.target),
          }}
        />
      </section>
      <ServiceMixCharts
        serviceCategories={data.service_category_distribution}
        serviceTypes={data.service_type_distribution}
        suffix="MTD"
      />
      <section className="grid gap-4 lg:grid-cols-2">
        <DistributionDoughnutChart
          rows={data.client_sources_distribution || []}
          title="Client Sources, MTD"
          valueType="sessions-revenue"
        />
        <DistributionDoughnutChart
          rows={data.package_distribution || []}
          title="Package Distribution, MTD"
          valueType="sessions-revenue"
        />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <DistributionDoughnutChart
          colorMap={CLIENT_TYPE_MTD_COLORS}
          rows={data.client_type_sessions_distribution || []}
          title="Client Type Contribution, MTD"
          valueType="sessions-revenue"
        />
        <DistributionDoughnutChart
          colorMap={SOURCE_CATEGORY_COLORS}
          rows={data.new_client_sources_distribution || []}
          title="New Client Sources, MTD"
          valueType="sessions-revenue"
        />
      </section>
      <section className="grid gap-4 2xl:grid-cols-2">
        <CumulativePacingChart
          title="Cumulative sales pacing"
          unit="money"
          dailyTrend={data.sales_trend}
          totalTarget={data.sales.month_target}
          toDate={data.date_range.to}
        />
        <CumulativePacingChart
          title="Cumulative volume pacing"
          unit="number"
          dailyTrend={data.sessions_trend}
          totalTarget={data.sessions.month_target}
          toDate={data.date_range.to}
        />
      </section>
      <section className="grid gap-4">
        <SeriesPanel
          averageTarget={averageDailySalesTarget}
          rows={calendarDailyData.salesRows}
          targetLabel="Avg target daily sales"
          actualLabel="Avg actual daily sales"
          title="Daily sales"
          unit="money"
        />
        <SeriesPanel
          averageTarget={averageDailyVolumeTarget}
          rows={calendarDailyData.sessionsRows}
          targetLabel="Avg target daily volume"
          actualLabel="Avg actual daily volume"
          title="Daily volume"
          unit="number"
        />
      </section>
    </>
  );
}

function AppointmentDensityHeatmap({ data }: { data: AppointmentDensityCell[] }) {
  const [statusFilter, setStatusFilter] = useState<'booked' | 'completed'>('booked');

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

  const gridMap = new Map<string, number>();
  let maxCount = 0;
  let completedCount = 0;
  let bookedCount = 0;

  for (const cell of data) {
    const isCompleted = cell.status === 'completed';
    const isNoShow = cell.status === 'no_show';
    const isBooked = isCompleted || isNoShow;

    if (isCompleted) {
      completedCount += cell.count;
    }

    if (isBooked) {
      bookedCount += cell.count;
    }

    const matchesFilter =
      statusFilter === 'completed' ? isCompleted : isBooked;

    if (matchesFilter) {
      const key = `${cell.day_of_week}-${cell.hour}`;
      const prev = gridMap.get(key) || 0;
      const newVal = prev + cell.count;
      gridMap.set(key, newVal);
      if (newVal > maxCount) {
        maxCount = newVal;
      }
    }
  }

  const formatHourLabel = (h: number): string => {
    if (h === 12) return '12 PM';
    return h > 12 ? `${h - 12} PM` : `${h} AM`;
  };

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-border pb-3 mb-4">
        <div>
          <h3 className="text-lg font-black text-brand-primary">Appointment booking density</h3>
          <p className="text-xs font-semibold text-slate-500 mt-0.5">
            Distribution of sessions by day of week and operating hour
          </p>
      </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 bg-white border border-brand-border rounded-lg shadow-sm h-8">
            <span className="text-sm font-black text-brand-primary">
              {percent(safeChartPercent(completedCount, bookedCount))}
            </span>
            <span className="text-[10px] font-black uppercase text-slate-500 whitespace-nowrap">
              completed/booked
            </span>
          </div>
          <div className="flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 h-8 items-center">
            <button
              className={`rounded-md px-3 text-xs font-black transition-all h-full flex items-center ${
                statusFilter === 'booked'
                  ? 'bg-white text-brand-primary shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
              onClick={() => setStatusFilter('booked')}
              type="button"
            >
              Booked
            </button>
            <button
              className={`rounded-md px-3 text-xs font-black transition-all h-full flex items-center ${
                statusFilter === 'completed'
                  ? 'bg-white text-brand-primary shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
              onClick={() => setStatusFilter('completed')}
              type="button"
            >
              Completed
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[760px] select-none">
          <div className="grid grid-cols-[60px_repeat(11,1fr)] gap-1 mb-1 text-center">
            <div className="text-left text-[11px] font-black text-slate-400 self-center">Day</div>
            {hours.map(h => (
              <div key={h} className="text-[11px] font-black text-slate-500">
                {formatHourLabel(h)}
              </div>
            ))}
          </div>

          <div className="space-y-1">
            {days.map((dayName, dayIdx) => {
              const dayNum = dayIdx + 1;
              return (
                <div key={dayName} className="grid grid-cols-[60px_repeat(11,1fr)] gap-1 text-center">
                  <div className="text-left text-[11px] font-black text-slate-600 self-center">
                    {dayName}
                  </div>
                  {hours.map(h => {
                    const count = gridMap.get(`${dayNum}-${h}`) || 0;
                    const opacity = maxCount ? 0.05 + (count / maxCount) * 0.85 : 0;
                    const cellBg = count > 0 
                      ? { backgroundColor: `rgba(0, 51, 153, ${opacity})` } 
                      : undefined;
                    const textClass = count > 0
                      ? (count / maxCount > 0.5 ? 'text-white' : 'text-brand-primary font-bold')
                      : 'text-slate-300';
                    const borderClass = count > 0
                      ? 'border border-brand-primary/20 hover:border-brand-primary/60 hover:scale-[1.05]'
                      : 'border border-slate-100/50 hover:bg-slate-100';

                    return (
                      <div
                        key={h}
                        className={`h-10 rounded flex items-center justify-center text-xs transition-all duration-200 cursor-pointer ${textClass} ${borderClass}`}
                        style={cellBg}
                        title={`${dayName} at ${formatHourLabel(h)}: ${count} ${
                          statusFilter === 'completed' ? 'completed sessions' : 'bookings'
                        }`}
                      >
                        {count > 0 ? count : '-'}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-brand-border pt-3 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="font-semibold">Density Legend:</span>
          <div className="flex items-center gap-1">
            <span className="h-4 w-6 rounded border border-slate-100/50 bg-slate-50 inline-block text-center text-[9px] text-slate-300">-</span>
            <span className="text-[10px] text-slate-400">0</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="h-4 w-6 rounded border border-brand-primary/20 bg-brand-primary/15 inline-block"></span>
            <span className="text-[10px] text-slate-400">Low</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="h-4 w-6 rounded border border-brand-primary/20 bg-brand-primary/50 inline-block"></span>
            <span className="text-[10px] text-slate-400">Medium</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="h-4 w-6 rounded border border-brand-primary/20 bg-brand-primary/90 inline-block"></span>
            <span className="text-[10px] text-slate-400">High</span>
          </div>
        </div>
        <span className="italic text-[10px] font-semibold text-slate-400">
          Showing {statusFilter === 'completed' ? 'completed appointments' : 'completed & no-show appointments'}
        </span>
      </div>
    </article>
  );
}

function CumulativePacingChart({
  title,
  unit,
  dailyTrend,
  totalTarget,
  toDate,
}: {
  title: string;
  unit: 'money' | 'number';
  dailyTrend: Array<{ date: string; value: number }>;
  totalTarget: number;
  toDate: string;
}) {
  const { calendarDates, dailyTargetMap } = useMemo(() => {
    const toDateObj = fromDateInput(toDate);
    const year = toDateObj.getFullYear();
    const month = toDateObj.getMonth();
    const daysInMonthVal = new Date(year, month + 1, 0).getDate();

    const calendarDates: string[] = [];
    const limitDate = toDateObj.getDate();
    for (let d = 1; d <= limitDate; d++) {
      const yyyy = year;
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      calendarDates.push(`${yyyy}-${mm}-${dd}`);
    }

    const dailyTargetMap = new Map<string, number>();
    let accumulatedTarget = 0;
    const dailyTarget = daysInMonthVal > 0 ? totalTarget / daysInMonthVal : 0;
    for (let d = 1; d <= daysInMonthVal; d++) {
      const yyyy = year;
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;
      accumulatedTarget += dailyTarget;
      dailyTargetMap.set(dateStr, accumulatedTarget);
    }

    return { calendarDates, dailyTargetMap };
  }, [toDate, totalTarget]);

  const { labels, actuals, targets } = useMemo(() => {
    // Map dailyTrend to a lookup object for O(1) matching
    const trendMap = new Map<string, number>();
    dailyTrend.forEach(row => {
      trendMap.set(row.date, row.value);
    });

    const labels: string[] = [];
    const actuals: number[] = [];
    const targets: number[] = [];
    let runningSum = 0;

    calendarDates.forEach((dateStr) => {
      labels.push(String(parseInt(dateStr.slice(8, 10), 10)));
      const dailyValue = trendMap.get(dateStr) || 0;
      runningSum += dailyValue;
      actuals.push(Math.round(runningSum));
      
      const targetVal = dailyTargetMap.get(dateStr) || 0;
      targets.push(Math.round(targetVal));
    });

    return { labels, actuals, targets };
  }, [dailyTrend, calendarDates, dailyTargetMap]);

  const primaryColor = '#003399'; // Core brand blue for actuals
  const targetColor = '#907AD6';  // Brand purple for pacing target
  const fillColor = 'rgba(0, 51, 153, 0.06)';

  const chartData = {
    labels,
    datasets: [
      {
        type: 'line' as const,
        label: 'Cumulative Actual',
        data: actuals,
        borderColor: primaryColor,
        backgroundColor: fillColor,
        fill: true,
        tension: 0.15,
        borderWidth: 2.5,
        pointBackgroundColor: primaryColor,
        pointHoverRadius: 6,
      },
      {
        type: 'line' as const,
        label: 'Target pacing',
        data: targets,
        borderColor: targetColor,
        borderDash: [5, 4],
        fill: false,
        tension: 0.05,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
      },
    ],
  };

  const valueFormat = (val: number) => {
    return unit === 'money' ? money(val) : number(val);
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        labels: {
          font: { weight: 'bold' as const },
          usePointStyle: true,
        },
      },
      tooltip: {
        padding: 12,
        callbacks: {
          label(context: any) {
            return `${context.dataset.label}: ${valueFormat(context.raw)}`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback(value: string | number) {
            return unit === 'money' ? compactMoney(Number(value)) : number(Number(value));
          },
        },
      },
      x: {
        grid: { display: false },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3 mb-3">
        <h3 className="text-lg font-black text-brand-primary">{title}</h3>
        <span className="inline-flex items-center rounded-full bg-brand-surface border border-brand-border px-2.5 py-0.5 text-xs font-bold text-slate-500">
          Target pacing uses calendar days
        </span>
      </div>
      {actuals.length ? (
        <div className="mt-3 h-[290px]">
          <Chart type="line" data={chartData} options={options} />
        </div>
      ) : (
        <EmptyRows label="No active working days in this period." />
      )}
    </article>
  );
}

const getPractitionerMeta = (name: string): { title: string; specialty: string } => {
  const lowerName = name.toLowerCase().trim();
  if (lowerName.includes('shalini') || lowerName.includes('rathnam')) {
    return { title: 'Senior Therapist', specialty: 'Physiotherapy' };
  }
  if (lowerName.includes('zahirah') || lowerName.includes('amran')) {
    return { title: 'Senior Therapist', specialty: 'Sports Therapy' };
  }
  if (lowerName.includes('eissya') || lowerName.includes('siti')) {
    return { title: 'Therapist', specialty: 'Physiotherapy' };
  }
  if (lowerName.includes('nandhini krisnan')) {
    return { title: 'Doctor', specialty: 'Acupuncture' };
  }
  if (lowerName.includes('s nandhini')) {
    return { title: 'Therapist', specialty: 'Acupuncture' };
  }
  if (lowerName.includes('izzat')) {
    return { title: 'Therapist', specialty: 'Sports Therapy' };
  }
  if (lowerName.includes('ishtimal')) {
    return { title: 'Therapist', specialty: 'Physiotherapy' };
  }
  if (lowerName.includes('azman') || lowerName.includes('ariff')) {
    return { title: 'Therapist', specialty: 'Sports Therapy' };
  }
  return { title: 'Therapist', specialty: 'Physiotherapy' };
};

function TherapistsView({ path }: { path: string }) {
  const { data, error, loading } = useResource<TherapistPerformanceDashboard>(path);

  if (loading) return <LoadingPanel />;
  if (error || !data) return <ApiState error={error} />;

  const rows = data.rows;
  const totals = rows.reduce((state, row) => ({
    hours: state.hours + row.delivered_hours,
    revenue: state.revenue + row.revenue,
    sessions: state.sessions + row.completed_sessions,
  }), { hours: 0, revenue: 0, sessions: 0 });

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard icon={UserRoundCheck} label="Practitioners" value={number(rows.length)} />
        <MetricCard icon={Gauge} label="Delivered sessions" value={number(totals.sessions)} />
        <MetricCard icon={Clock} label="Delivered hours" value={number(Math.round(totals.hours), 0)} />
      </section>
      <section className="surface-panel overflow-hidden">
        <div className="border-b border-brand-border p-4">
          <h3 className="text-lg font-black">Practitioner productivity</h3>
        </div>
        {rows.length === 0 ? (
          <EmptyRows label="No practitioner data in this period." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm table-fixed">
              <thead className="bg-brand-surface text-xs font-black uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3" style={{ width: '15%' }}>Practitioner</th>
                  <th className="px-4 py-3" style={{ width: '12%' }}>Title</th>
                  <th className="px-4 py-3" style={{ width: '12%' }}>Specialty</th>
                  <th className="px-4 py-3" style={{ width: '12%' }}>Delivered sessions</th>
                  <th className="px-4 py-3" style={{ width: '12%' }}>Delivered hours</th>
                  <th className="px-4 py-3" style={{ width: '15%' }}>Productivity</th>
                  <th className="px-4 py-3" style={{ width: '12%' }}>Hour efficient</th>
                  <th className="px-4 py-3" style={{ width: '10%' }}>ABR</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => {
                  const meta = getPractitionerMeta(row.therapist_name);
                  return (
                    <tr className="border-t border-brand-border" key={row.therapist_id || row.therapist_name}>
                      <td className="px-4 py-3 font-black truncate">{row.therapist_name}</td>
                      <td className="px-4 py-3 text-slate-600 font-semibold truncate">{meta.title}</td>
                      <td className="px-4 py-3 text-slate-600 font-semibold truncate">{meta.specialty}</td>
                      <td className="px-4 py-3">{number(row.completed_sessions)}</td>
                      <td className="px-4 py-3">{number(Math.round(row.delivered_hours), 0)}</td>
                      <td className="px-4 py-3"><Progress value={row.utilization_rate} /></td>
                      <td className="px-4 py-3">{number(row.hour_efficiency, 2)}</td>
                      <td className="px-4 py-3 text-slate-400 font-bold">-</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function MetricCard({ detail, icon: Icon, label, value }: { detail?: string; icon: typeof Gauge; label: string; value: string }) {
  return (
    <article className="surface-panel p-4">
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-lavender/40 text-brand-primary">
        <Icon className="h-4 w-4" />
      </span>
      <p className="mt-4 text-xs font-black uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
      {detail ? <p className="mt-2 text-sm font-semibold text-slate-500">{detail}</p> : null}
    </article>
  );
}

function TrendPanel({
  rows,
  secondaryLabel,
  title,
}: {
  rows: Array<{ label: string; primary: number; secondary: number }>;
  secondaryLabel: string;
  title: string;
}) {
  const max = Math.max(...rows.map(row => row.primary), 1);

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black">{title}</h3>
      <div className="mt-4 grid gap-3">
        {rows.length === 0 ? <EmptyRows label="No monthly data in this period." /> : rows.map(row => (
          <div className="grid gap-2 md:grid-cols-[92px_1fr_auto]" key={row.label}>
            <p className="text-sm font-black">{row.label}</p>
            <div className="h-9 overflow-hidden rounded-lg bg-brand-surface">
              <div className="flex h-full items-center bg-brand-primary px-3 text-xs font-black text-white" style={{ width: `${Math.max((row.primary / max) * 100, 8)}%` }}>
                {money(row.primary)}
              </div>
            </div>
            <p className="text-sm font-bold text-slate-500">{number(row.secondary)} {secondaryLabel}</p>
          </div>
        ))}
      </div>
    </article>
  );
}

function SeriesPanel({
  averageTarget = 0,
  rows,
  targetLabel,
  actualLabel,
  title,
  unit,
}: {
  averageTarget?: number;
  rows: Array<{ label: string; value: number }>;
  targetLabel?: string;
  actualLabel?: string;
  title: string;
  unit: 'money' | 'number';
}) {
  const valueLabel = unit === 'money' ? money : (value: number) => number(value);
  const compactLabel = unit === 'money' ? compactMoney : (value: number) => number(value);
  const averageValueLabel = unit === 'money' ? money : (value: number) => number(value, 1);
  const max = Math.max(...rows.map(row => row.value), averageTarget, 1);
  const targetPosition = averageTarget > 0 ? Math.min(Math.max((averageTarget / max) * 100, 0), 100) : 0;

  const averageActual = rows.length > 0 ? rows.reduce((sum, row) => sum + row.value, 0) / rows.length : 0;
  const actualPosition = averageActual > 0 ? Math.min(Math.max((averageActual / max) * 100, 0), 100) : 0;

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-black text-brand-primary">{title}</h3>
        <div className="flex flex-wrap gap-2">
          {averageTarget > 0 ? (
            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-black text-amber-700">
              {targetLabel}: {averageValueLabel(averageTarget)}
            </span>
          ) : null}
          {averageActual > 0 ? (
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-black text-emerald-700">
              {actualLabel || 'Avg daily actual'}: {averageValueLabel(averageActual)}
            </span>
          ) : null}
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyRows label="No daily data in this period." />
        </div>
      ) : (
        <div className="mt-6 select-none">
          <div className="flex justify-between gap-1.5 overflow-hidden">
            {rows.map(row => (
              <span
                className="min-h-[16px] w-full min-w-0 flex-1 truncate text-center text-[9px] font-black text-brand-primary sm:text-[10px] md:text-xs"
                key={`value-${row.label}`}
              >
                {row.value > 0 ? compactLabel(row.value) : ''}
              </span>
            ))}
          </div>
          <div className="relative mt-1 h-[130px]">
            {averageTarget > 0 ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-dashed border-amber-500"
                style={{ bottom: `${targetPosition}%` }}
              >
                <span className="absolute right-0 -translate-y-1/2 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-600 shadow-sm border border-amber-200">
                  {averageValueLabel(averageTarget)}
                </span>
              </div>
            ) : null}
            {averageActual > 0 ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-dashed border-emerald-500"
                style={{ bottom: `${actualPosition}%` }}
              >
                <span className="absolute left-0 -translate-y-1/2 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-600 shadow-sm border border-emerald-200">
                  {averageValueLabel(averageActual)}
                </span>
              </div>
            ) : null}
            <div className="flex h-full items-end justify-between gap-1.5 overflow-hidden">
              {rows.map(row => (
                <div
                  className="flex h-full min-w-0 flex-1 items-end rounded-t bg-brand-surface"
                  key={row.label}
                  title={`${row.label}: ${valueLabel(row.value)}${averageTarget > 0 ? ` vs ${averageValueLabel(averageTarget)} target` : ''}${averageActual > 0 ? ` (Avg actual: ${averageValueLabel(averageActual)})` : ''}`}
                >
                  <div
                    className="w-full animate-fade-in rounded-t bg-brand-primary"
                    style={{ height: `${row.value > 0 ? Math.max((row.value / max) * 100, 4) : 0}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1 flex justify-between gap-1.5 overflow-hidden">
            {rows.map(row => (
              <p className="w-full min-w-0 flex-1 truncate text-center text-[9px] font-black text-slate-500 sm:text-[10px] md:text-xs" key={row.label}>
                {parseInt(row.label.slice(8, 10), 10)}
              </p>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

function DistributionPanel({ rows, title }: { rows: DistributionMetric[]; title: string }) {
  const max = Math.max(...rows.map(row => row.value), 1);

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black">{title}</h3>
      <div className="mt-4 grid gap-3">
        {rows.length === 0 ? <EmptyRows label="No rows returned." /> : rows.map(row => (
          <div key={row.label}>
            <div className="mb-1 flex items-center justify-between gap-2 text-sm">
              <span className="truncate font-bold">{row.label}</span>
              <span className="shrink-0 font-black text-brand-primary">{number(row.value, 1)}</span>
            </div>
            <div className="h-2 rounded-full bg-brand-surface">
              <div className="h-2 rounded-full bg-brand-purple" style={{ width: `${Math.max((row.value / max) * 100, 5)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

function LoadingPanel() {
  return <div className="surface-panel min-h-[220px] animate-pulse p-5 text-sm font-bold text-slate-500">Loading live analytics...</div>;
}

function ApiState({ error }: { error: DashboardApiError | null }) {
  const label = error?.status === 401
    ? 'Live analytics stays protected while this UI preview is open without sign-in.'
    : error?.message || 'No analytics response was returned.';
  return <div className="surface-panel p-5 text-sm font-bold text-slate-600">{label}</div>;
}

function EmptyRows({ label }: { label: string }) {
  return <p className="rounded-lg border border-dashed border-brand-border bg-brand-surface p-4 text-sm font-bold text-slate-500">{label}</p>;
}

function Progress({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 rounded-full bg-brand-surface">
        <div className="h-2 rounded-full bg-clinic-green" style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} />
      </div>
      <span className="w-14 text-right font-black">{percent(value)}</span>
    </div>
  );
}

function analyticsTitle(mode: AnalyticsMode) {
  if (mode === 'daily') return 'Daily performance';
  if (mode === 'insights') return 'Business intelligence';
  if (mode === 'therapists') return 'Practitioner productivity';
  return 'Year-to-date overview';
}

function money(value: number) {
  return new Intl.NumberFormat('en-MY', {
    currency: 'MYR',
    maximumFractionDigits: 0,
    style: 'currency',
  }).format(value || 0).replace(/^MYR\s?/, 'RM ');
}

function compactMoney(value: number) {
  return new Intl.NumberFormat('en-US', {
    compactDisplay: 'short',
    maximumFractionDigits: 1,
    notation: 'compact',
  }).format(value || 0);
}

function number(value: number, digits = 0) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value || 0);
}

function percent(value: number) {
  return `${number(value, 1)}%`;
}

function signedPercent(value: number) {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${percent(value)}`;
}

function distributionColor(label: string, index: number, colorMap?: Record<string, string>, fallbackColors = DEFAULT_DISTRIBUTION_COLORS) {
  const key = label.trim().toLowerCase();
  return colorMap?.[key] || fallbackColors[index % fallbackColors.length];
}

function achievementBadgeClass(value: number) {
  if (value < 100) return 'bg-clinic-red/15 text-clinic-red border border-clinic-red/25';
  return 'bg-clinic-green/15 text-clinic-green border border-clinic-green/25';
}

function isColorDark(hexColor: string): boolean {
  if (!hexColor || hexColor[0] !== '#') return true;
  const cleanHex = hexColor.replace('#', '');
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return true;
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq < 160;
}

function kpiToneClass(tone?: 'positive' | 'negative') {
  if (tone === 'positive') return 'text-clinic-green';
  if (tone === 'negative') return 'text-clinic-red';
  return '';
}

function benchmarkVariance(actual: number, benchmark: number) {
  if (!benchmark) return 0;
  return ((actual - benchmark) / benchmark) * 100;
}

function safeChartPercent(value: number, total: number) {
  if (!total) return 0;
  return (value / total) * 100;
}

function daysInSelectedMonth(value: string) {
  const date = fromDateInput(value);
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

function shortDate(value: string) {
  if (!value) return '';
  const parts = value.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return value;
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }).format(date);
}

function formatMonth(value: string) {
  if (!value) return '';
  const parts = value.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  if (isNaN(year) || isNaN(month)) return value;
  const date = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat('en-US', { month: 'long' }).format(date);
}

function insightAxisLabel(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return shortDate(value);
  }

  if (/^\d{4}-\d{2}$/.test(value)) {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    return new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(new Date(year, month - 1, 1));
  }

  return value;
}

function monthRange(fromMonth: string, toMonth: string) {
  const normalizedFrom = fromMonth <= toMonth ? fromMonth : toMonth;
  const normalizedTo = fromMonth <= toMonth ? toMonth : fromMonth;
  const start = new Date(Number(normalizedFrom.slice(0, 4)), Number(normalizedFrom.slice(5, 7)) - 1, 1);
  const end = new Date(Number(normalizedTo.slice(0, 4)), Number(normalizedTo.slice(5, 7)), 0);

  return {
    from: toDateInput(start),
    to: toDateInput(end),
  };
}

interface MonthRangePickerProps {
  fromMonth: string;
  toMonth: string;
  onChange: (from: string, to: string) => void;
  label?: string;
}

export function MonthRangePicker({ fromMonth, toMonth, onChange, label = "Month range" }: MonthRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const formatFriendlyMonth = (monthStr: string) => {
    if (!monthStr) return '';
    const parts = monthStr.split('-');
    if (parts.length !== 2) return monthStr;
    const year = parseInt(parts[0], 10);
    const monthIndex = parseInt(parts[1], 10) - 1;
    const date = new Date(year, monthIndex, 1);
    return date.toLocaleString('en-US', { month: 'short', year: 'numeric' });
  };

  return (
    <div className="relative flex flex-col gap-1.5 w-full min-w-0" ref={containerRef}>
      <span className="text-[11px] font-black uppercase text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="field flex items-center justify-between gap-2 px-3 py-2 text-left bg-white border border-brand-border rounded-xl shadow-sm text-xs font-bold text-slate-700 hover:bg-slate-50/50 hover:border-brand-primary active:scale-[0.99] transition duration-150 min-h-[42px]"
      >
        <span className="flex items-center gap-2 truncate">
          <CalendarDays className="h-4 w-4 text-slate-400 shrink-0" />
          <span className="truncate">
            {formatFriendlyMonth(fromMonth)} - {formatFriendlyMonth(toMonth)}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-[calc(100%+4px)] left-0 z-50 flex flex-col gap-3 p-4 bg-white border border-brand-border rounded-2xl shadow-2xl overflow-hidden w-[240px]">
          <label className="field-label text-[10px]">
            Start month
            <input
              type="month"
              className="field min-h-[36px] text-xs px-2"
              value={fromMonth}
              onChange={e => onChange(e.target.value, toMonth)}
            />
          </label>
          <label className="field-label text-[10px]">
            End month
            <input
              type="month"
              className="field min-h-[36px] text-xs px-2"
              value={toMonth}
              onChange={e => onChange(fromMonth, e.target.value)}
            />
          </label>
        </div>
      )}
    </div>
  );
}

interface MonthPickerProps {
  selectedMonth: string;
  onChange: (value: string) => void;
  label?: string;
}

export function MonthPicker({ selectedMonth, onChange, label = "Select month" }: MonthPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const formatFriendlyMonth = (monthStr: string) => {
    if (!monthStr) return '';
    const parts = monthStr.split('-');
    if (parts.length !== 2) return monthStr;
    const year = parseInt(parts[0], 10);
    const monthIndex = parseInt(parts[1], 10) - 1;
    const date = new Date(year, monthIndex, 1);
    return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  };

  return (
    <div className="relative flex flex-col gap-1.5 w-full min-w-0" ref={containerRef}>
      <span className="text-[11px] font-black uppercase text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="field flex items-center justify-between gap-2 px-3 py-2 text-left bg-white border border-brand-border rounded-xl shadow-sm text-xs font-bold text-slate-700 hover:bg-slate-50/50 hover:border-brand-primary active:scale-[0.99] transition duration-150 min-h-[42px]"
      >
        <span className="flex items-center gap-2 truncate">
          <CalendarDays className="h-4 w-4 text-slate-400 shrink-0" />
          <span className="truncate">
            {formatFriendlyMonth(selectedMonth)}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-[calc(100%+4px)] left-0 z-50 flex flex-col gap-3 p-4 bg-white border border-brand-border rounded-2xl shadow-2xl overflow-hidden w-[240px]">
          <label className="field-label text-[10px]">
            Choose month
            <input
              type="month"
              className="field min-h-[36px] text-xs px-2"
              value={selectedMonth}
              onChange={e => {
                onChange(e.target.value);
                setIsOpen(false);
              }}
            />
          </label>
        </div>
      )}
    </div>
  );
}

interface YearPickerProps {
  selectedYear: string;
  onChange: (value: string) => void;
  options: string[];
  label?: string;
}

export function YearPicker({ selectedYear, onChange, options, label = "Select year" }: YearPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative flex flex-col gap-1.5 w-full min-w-0" ref={containerRef}>
      <span className="text-[11px] font-black uppercase text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="field flex items-center justify-between gap-2 px-3 py-2 text-left bg-white border border-brand-border rounded-xl shadow-sm text-xs font-bold text-slate-700 hover:bg-slate-50/50 hover:border-brand-primary active:scale-[0.99] transition duration-150 min-h-[42px]"
      >
        <span className="flex items-center gap-2 truncate">
          <CalendarDays className="h-4 w-4 text-slate-400 shrink-0" />
          <span className="truncate">
            {selectedYear}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-[calc(100%+4px)] left-0 z-50 flex flex-col gap-3 p-3 bg-white border border-brand-border rounded-2xl shadow-2xl overflow-hidden w-[180px]">
          <div className="flex flex-col gap-1 max-h-[200px] overflow-y-auto">
            {options.map(year => (
              <button
                key={year}
                type="button"
                onClick={() => {
                  onChange(year);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs font-bold rounded-lg transition duration-150 ${
                  selectedYear === year
                    ? 'bg-brand-primary text-white font-black'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {year}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
