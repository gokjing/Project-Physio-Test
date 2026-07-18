'use client';

import { useEffect, useMemo, useState } from 'react';
import { Chart as ChartJS, registerables } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import {
  Activity,
  Building2,
  CircleDollarSign,
  ClipboardList,
  Gauge,
  UserRoundCheck,
  Users,
  UserPlus
} from 'lucide-react';
import { useResource } from './dashboard-api';
import DateRangePicker, {
  DateRangePreset,
  getDateRange,
  normalizeCustomRange,
  toDateInput
} from './date-range-picker';
import { CustomSelect } from './custom-select';
import { ClinicNetworkOverview } from '../types/clinics';
import { AnalyticsServiceType } from '../types/analytics';
import { OperationsDailyOverview } from '../lib/operations/daily-overview';

ChartJS.register(...registerables);

const STATIC_LOCATIONS = [
  { id: 'all', name: 'All Locations' },
  { id: 'd3b07384-d113-4956-a5d6-ec24d36ef5c3', name: 'Prime Motion Ipoh' },
];

const CLIENT_SOURCE_COLORS: Record<string, string> = {
  referrals: '#003399',
  'walk-in': '#2970FF',
  marketing: '#3BB5FF',
  'social media': '#9079D6',
  patients: '#DABFFF',
  'patient referral': '#DABFFF',
  other: '#BFBFBF',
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

function number(value: number, digits = 0) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value || 0);
}

function money(value: number) {
  return new Intl.NumberFormat('en-MY', {
    currency: 'MYR',
    maximumFractionDigits: 0,
    style: 'currency',
  }).format(value || 0).replace(/^MYR\s?/, 'RM ');
}

function percent(value: number) {
  return `${number(value, 1)}%`;
}

function safeChartPercent(value: number, total: number) {
  if (!total) return 0;
  return (value / total) * 100;
}

function distributionColor(label: string, index: number, colorMap?: Record<string, string>) {
  const key = label.trim().toLowerCase();
  return colorMap?.[key] || DEFAULT_DISTRIBUTION_COLORS[index % DEFAULT_DISTRIBUTION_COLORS.length];
}

function isColorDark(color: string): boolean {
  if (!color) return true;
  let r = 0, g = 0, b = 0;

  if (color.startsWith('#')) {
    const cleanHex = color.replace('#', '');
    if (cleanHex.length === 3) {
      r = parseInt(cleanHex[0] + cleanHex[0], 16);
      g = parseInt(cleanHex[1] + cleanHex[1], 16);
      b = parseInt(cleanHex[2] + cleanHex[2], 16);
    } else if (cleanHex.length === 6) {
      r = parseInt(cleanHex.substring(0, 2), 16);
      g = parseInt(cleanHex.substring(2, 4), 16);
      b = parseInt(cleanHex.substring(4, 6), 16);
    }
  } else if (color.startsWith('rgb')) {
    const match = color.match(/\d+/g);
    if (match && match.length >= 3) {
      r = parseInt(match[0], 10);
      g = parseInt(match[1], 10);
      b = parseInt(match[2], 10);
    }
  } else {
    return true;
  }

  if (isNaN(r) || isNaN(g) || isNaN(b)) return true;
  return ((r * 299 + g * 587 + b * 114) / 1000) < 160;
}

function LoadingPanel() {
  return <div className="surface-panel min-h-[220px] animate-pulse p-5 text-sm font-bold text-slate-500">Loading daily overview analytics...</div>;
}

function ApiState({ error }: { error: any }) {
  const label = error?.status === 401
    ? 'Daily overview analytics stays protected while this UI preview is open without sign-in.'
    : error?.message || 'No daily overview response was returned.';
  return <div className="surface-panel p-5 text-sm font-bold text-slate-600">{label}</div>;
}

function EmptyRows({ label }: { label: string }) {
  return <p className="rounded-lg border border-dashed border-brand-border bg-brand-surface p-4 text-sm font-bold text-slate-500">{label}</p>;
}

function DistributionBreakdown({
  rows,
  total,
}: {
  rows: Array<{ label: string; value: number; color: string }>;
  total: number;
}) {
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {rows.map(row => (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-brand-surface px-3 py-2" key={row.label}>
          <span className="flex min-w-0 items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
            <span className="truncate text-xs font-black text-slate-600">{row.label}</span>
          </span>
          <span className="shrink-0 text-xs font-black text-brand-primary">
            {number(row.value)} ({percent(safeChartPercent(row.value, total))})
          </span>
        </div>
      ))}
    </div>
  );
}

export default function OperationsDailyWorkspace() {
  const today = useMemo(() => toDateInput(new Date()), []);
  const [dateRangePreset, setDateRangePreset] = useState<DateRangePreset>('this-month');
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);

  const [locationId, setLocationId] = useState('all');
  const [therapistId, setTherapistId] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [serviceCategory, setServiceCategory] = useState('');

  const { from, to } = useMemo(() => {
    return dateRangePreset === 'custom'
      ? normalizeCustomRange(customFrom, customTo)
      : getDateRange(dateRangePreset, today);
  }, [dateRangePreset, customFrom, customTo, today]);

  // Load locations
  const locationPath = useMemo(() => `/api/clinics/locations?light=true`, []);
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

  const locationOptions = useMemo(() => {
    return visibleLocations.map(loc => ({ label: loc.name, value: loc.id }));
  }, [visibleLocations]);

  const therapistOptionsPath = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    if (locationId) {
      params.set('location_id', locationId);
    }
    return `/api/operations/daily-overview/therapists?${params.toString()}`;
  }, [from, locationId, to]);

  const therapists = useResource<Array<{ label: string; value: string }>>(therapistOptionsPath);
  const therapistOptions = useMemo(() => [
    { label: 'All therapists', value: '' },
    ...(therapists.data || []),
  ], [therapists.data]);

  useEffect(() => {
    if (!therapists.data) return;
    const isValid = therapistId === '' || therapists.data.some(option => option.value === therapistId);
    if (!isValid) {
      setTherapistId('');
    }
  }, [therapistId, therapists.data]);

  const serviceTypeOptions = useMemo(() => [
    { label: 'All types', value: '' },
    { label: 'At Center', value: 'At Center' },
    { label: 'At Home', value: 'At Home' },
    { label: 'Onsite', value: 'Onsite' },
  ], []);

  // API query path
  const path = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    if (locationId) {
      params.set('location_id', locationId);
    }
    if (therapistId) {
      params.set('therapist_id', therapistId);
    }
    if (serviceType) {
      params.set('service_type', serviceType);
    }
    if (serviceCategory) {
      params.set('service_category', serviceCategory);
    }
    return `/api/operations/daily-overview?${params.toString()}`;
  }, [from, to, locationId, therapistId, serviceType, serviceCategory]);

  const { data, error, loading } = useResource<OperationsDailyOverview>(path);

  const serviceCategoryOptions = useMemo(() => {
    const categories = data?.service_category_by_therapist.categories.map(category => category.label) || [];
    const values = [...new Set([...categories, serviceCategory].filter(Boolean))].sort();
    return [
      { label: 'All service categories', value: '' },
      ...values.map(cat => ({ label: cat, value: cat })),
    ];
  }, [data?.service_category_by_therapist.categories, serviceCategory]);

  return (
    <div className="space-y-5">
      <section className="surface-panel p-4">
        <div className="mb-3 text-xs font-black uppercase text-brand-primary">Filter</div>
        <div className="grid gap-3 items-end grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
          <DateRangePicker
            preset={dateRangePreset}
            customFrom={customFrom}
            customTo={customTo}
            todayVal={today}
            onChange={(preset, fromValue, toValue) => {
              setDateRangePreset(preset);
              setCustomFrom(fromValue);
              setCustomTo(toValue);
            }}
          />
          <CustomSelect
            label="Clinic location"
            value={locationId}
            onChange={setLocationId}
            options={locationOptions}
            icon={Building2}
          />
          <CustomSelect
            label="Therapist"
            value={therapistId}
            onChange={setTherapistId}
            options={therapistOptions}
            icon={UserRoundCheck}
          />
          <CustomSelect
            label="Service type"
            value={serviceType}
            onChange={(value) => setServiceType(value as AnalyticsServiceType | '')}
            options={serviceTypeOptions}
            icon={ClipboardList}
          />
          <CustomSelect
            label="Service category"
            value={serviceCategory}
            onChange={setServiceCategory}
            options={serviceCategoryOptions}
            icon={ClipboardList}
          />
        </div>
      </section>

      {loading ? (
        <LoadingPanel />
      ) : error || !data ? (
        <ApiState error={error} />
      ) : (
        <>
          {/* KPI Cards Grid */}
          <section className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard
              detail={`vs ${money(data.kpis.average_daily_revenue_target)} avg daily target`}
              icon={CircleDollarSign}
              label="Actual revenue"
              tone="green"
              value={money(data.kpis.actual_revenue)}
            />
            <SummaryCard
              detail={`vs ${number(data.kpis.average_daily_sessions_target, 1)} avg daily target`}
              icon={Gauge}
              label="Actual # sessions sold"
              tone="blue"
              value={number(data.kpis.actual_sessions_sold, 1)}
            />
            <SummaryCard
              icon={Activity}
              label="Delivered Sessions"
              value={data.kpis.delivered_sessions}
              tone="blue"
            />
            <SummaryCard
              icon={UserPlus}
              label="New Clients"
              value={data.kpis.new_clients}
              tone="green"
            />
            <SummaryCard
              icon={Users}
              label="Existing Clients"
              value={data.kpis.repeat_clients}
              tone="amber"
            />
          </section>

          {/* Distribution Charts */}
          <section className="grid gap-4 lg:grid-cols-2">
            <NewVsRepeatDoughnutChart
              newCount={data.kpis.new_clients}
              repeatCount={data.kpis.repeat_clients}
              title="Delivered Sessions by client type"
            />
            <ClientSourceDoughnutChart
              rows={data.client_source_distribution}
              title="Delivered Sessions by client sources"
            />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <PaidDistributionDoughnutChart
              colorMap={CLIENT_TYPE_MTD_COLORS}
              rows={(data.client_type_sessions_distribution || []).map(r => ({
                label: r.label,
                value: r.revenue || 0,
                sessions: r.value,
              }))}
              title="Sales by Client Mix"
            />
            <PaidDistributionDoughnutChart
              colorMap={CLIENT_SOURCE_COLORS}
              rows={(data.new_client_sources_distribution || []).map(r => ({
                label: r.label,
                value: r.revenue || 0,
                sessions: r.value,
              }))}
              title="New Client Sales by Sources"
            />
          </section>

          {/* Service Category by Therapist Stacked Bar Chart */}
          <TherapistServiceCategoryChart
            data={data.service_category_by_therapist}
            title="Service Category by Therapist"
          />

          {/* Appointment Booking Density Heatmap */}
          <AppointmentDensityHeatmap data={data.appointment_density || []} />
        </>
      )}
    </div>
  );
}

function SummaryCard({
  detail,
  icon: Icon,
  label,
  tone,
  value,
}: {
  detail?: string;
  icon: any;
  label: string;
  tone?: string;
  value: number | string;
}) {
  return (
    <article className="surface-panel p-4 flex flex-col justify-between h-full min-h-[140px]">
      <div>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-lavender/40 text-brand-primary">
          <Icon className="h-4 w-4" />
        </span>
        <p className="mt-4 text-xs font-black uppercase text-slate-500 tracking-wide">{label}</p>
        <p className="mt-1 break-words text-2xl font-black text-brand-blackberry">{typeof value === 'number' ? number(value) : value}</p>
      </div>
      {detail ? (
        <p className="mt-3 text-xs font-bold text-slate-500 pt-2 border-t border-brand-border/45">{detail}</p>
      ) : null}
    </article>
  );
}

function NewVsRepeatDoughnutChart({
  newCount,
  repeatCount,
  title,
}: {
  newCount: number;
  repeatCount: number;
  title: string;
}) {
  const total = newCount + repeatCount;
  const breakdownRows = [
    { label: 'New Clients', value: newCount, color: '#3BB5FF' },
    { label: 'Existing Clients', value: repeatCount, color: '#003399' },
  ].filter(row => row.value > 0);

  const chartData = {
    labels: breakdownRows.map(row => row.label),
    datasets: [
      {
        data: breakdownRows.map(row => row.value),
        backgroundColor: breakdownRows.map(row => row.color),
        borderColor: '#FFFFFF',
        borderWidth: 3,
        hoverOffset: 6,
      },
    ],
  };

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
          const labelText = `${number(value)} (${percent(pct)})`;

          ctx.font = 'bold 10px Inter, sans-serif';
          ctx.fillText(labelText, labelX, labelY);
        });
      });
      ctx.restore();
    }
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
            return `${context.label}: ${number(value)} clients (${percent(safeChartPercent(value, total))})`;
          },
        },
      },
    },
    responsive: true,
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {total > 0 ? (
        <div className="mt-3 h-[260px]">
          <Chart type="doughnut" data={chartData} options={options} plugins={[sliceLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No client mix data in this period." />
      )}
    </article>
  );
}

function ClientSourceDoughnutChart({
  rows,
  title,
}: {
  rows: Array<{ label: string; value: number }>;
  title: string;
}) {
  const chartRows = rows.filter(row => row.value > 0);
  const total = chartRows.reduce((sum, row) => sum + row.value, 0);
  const breakdownRows = chartRows.map((row, index) => ({
    ...row,
    color: distributionColor(row.label, index, CLIENT_SOURCE_COLORS),
  }));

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
          const labelText = `${number(value)} (${percent(pct)})`;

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
        backgroundColor: breakdownRows.map(row => row.color),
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
            return `${context.label}: ${number(value)} clients (${percent(safeChartPercent(value, total))})`;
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
        <div className="mt-3 h-[260px]">
          <Chart type="doughnut" data={data} options={options} plugins={[sliceLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No client source data in this period." />
      )}
    </article>
  );
}

function PaidDistributionDoughnutChart({
  colorMap,
  fallbackColors,
  rows,
  title,
}: {
  colorMap?: Record<string, string>;
  fallbackColors?: string[];
  rows: Array<{ label: string; value: number; sessions?: number }>;
  title: string;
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
          const labelText = `${number(value)} (${percent(pct)})`;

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
        backgroundColor: chartRows.map((row, index) => distributionColor(row.label, index, colorMap)),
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
            const sessionsStr = row && 'sessions' in row && row.sessions !== undefined && row.sessions > 0
              ? ` - ${number(row.sessions)} sessions sold`
              : '';
            return `${context.label}: ${number(value)} (${pct})${sessionsStr}`;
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
        <div className="mt-3 h-[260px]">
          <Chart type="doughnut" data={data} options={options} plugins={[sliceLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No paid distribution data in this period." />
      )}
    </article>
  );
}

function TherapistServiceCategoryChart({
  data,
  title,
}: {
  data: {
    therapists: string[];
    categories: Array<{
      label: string;
      values: number[];
    }>;
  };
  title: string;
}) {
  const barValueLabelsPlugin = {
    id: 'barValueLabels',
    afterDatasetsDraw(chart: any) {
      const { ctx } = chart;
      ctx.save();
      chart.data.datasets.forEach((dataset: any, datasetIndex: number) => {
        const meta = chart.getDatasetMeta(datasetIndex);
        if (!meta.visible) return;
        const color = Array.isArray(dataset.backgroundColor)
          ? dataset.backgroundColor[0]
          : dataset.backgroundColor;
        ctx.fillStyle = isColorDark(String(color)) ? '#FFFFFF' : '#2C2A4A';
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        meta.data.forEach((element: any, index: number) => {
          const value = Number(dataset.data[index]) || 0;
          if (!value) return;
          const props = element.getProps(['x', 'y', 'base', 'width'], true);
          const height = Math.abs(props.base - props.y);
          if (height < 16 || props.width < 18) return;
          ctx.fillText(number(value), props.x, props.y + (props.base - props.y) / 2);
        });
      });
      ctx.restore();
    },
  };

  const chartData = {
    labels: data.therapists,
    datasets: data.categories.map((cat, index) => ({
      label: cat.label,
      data: cat.values,
      backgroundColor: DEFAULT_DISTRIBUTION_COLORS[index % DEFAULT_DISTRIBUTION_COLORS.length],
      borderColor: '#FFFFFF',
      borderWidth: 1.5,
    })),
  };

  const options = {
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
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const value = Number(context.raw) || 0;
            return `${context.dataset.label}: ${number(value)} sessions`;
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
          precision: 0,
          stepSize: 1,
          callback(value: string | number) {
            const numericValue = Number(value);
            return Number.isInteger(numericValue) ? number(numericValue) : '';
          },
        },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {data.therapists.length ? (
        <div className="mt-3 h-[320px]">
          <Chart type="bar" data={chartData} options={options} plugins={[barValueLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No service category distribution data in this period." />
      )}
    </article>
  );
}

interface AppointmentDensityCell {
  day_of_week: number;
  hour: number;
  status: 'completed' | 'cancelled' | 'no_show';
  count: number;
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
          <h3 className="text-lg font-black text-brand-primary">Appointment Booking Density</h3>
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
