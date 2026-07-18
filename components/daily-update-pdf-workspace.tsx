'use client';

import { useMemo, useState } from 'react';
import { Chart as ChartJS, registerables } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import {
  Activity,
  BarChart3,
  Building2,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  Gauge,
  Loader2,
  Tag,
  UserPlus,
  UserRoundCheck,
  Users,
} from 'lucide-react';
import DateRangePicker, { DateRangePreset, getDateRange, normalizeCustomRange, toDateInput } from './date-range-picker';
import { CustomSelect } from './custom-select';
import { DashboardApiError, useResource } from './dashboard-api';
import { AnalyticsProductType, AnalyticsServiceType, DailyPerformance, DistributionMetric } from '../types/analytics';
import { ClinicNetworkOverview } from '../types/clinics';
import type { OperationsDailyOverview } from '../lib/operations/daily-overview';

ChartJS.register(...registerables);

type ExportPage = 'operations-daily' | 'performance-daily';

const exportPages: Array<{
  description: string;
  icon: typeof Activity;
  label: string;
  value: ExportPage;
}> = [
  {
    description: 'Same KPI cards, charts, and sections as Operations > Daily Overview.',
    icon: Activity,
    label: 'Daily Overview',
    value: 'operations-daily',
  },
  {
    description: 'Same KPI cards, charts, and sections as Performance > MTD Overview.',
    icon: BarChart3,
    label: 'MTD Overview',
    value: 'performance-daily',
  },
];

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

const CHART_COLORS = ['#003399', '#3BB5FF', '#9079D6', '#DABFFF', '#2970FF', '#BFBFBF', '#2C2A4A', '#5777D5'];
const DEFAULT_DISTRIBUTION_COLORS = ['#003399', '#3BB5FF', '#9079D6', '#DABFFF', '#2970FF', '#BFBFBF'];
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

export default function DailyUpdatePdfWorkspace() {
  const today = useMemo(() => toDateInput(new Date()), []);
  const [selectedPage, setSelectedPage] = useState<ExportPage>('operations-daily');
  const [printing, setPrinting] = useState(false);
  const [hideNavigation, setHideNavigation] = useState(false);

  const [dailyPreset, setDailyPreset] = useState<DateRangePreset>('this-month');
  const [dailyCustomFrom, setDailyCustomFrom] = useState(today);
  const [dailyCustomTo, setDailyCustomTo] = useState(today);
  const [dailyLocationId, setDailyLocationId] = useState('all');
  const [dailyTherapistId, setDailyTherapistId] = useState('');
  const [dailyServiceType, setDailyServiceType] = useState('');
  const [dailyServiceCategory, setDailyServiceCategory] = useState('');

  const [mtdMonth, setMtdMonth] = useState(() => today.slice(0, 7));
  const [mtdLocationId, setMtdLocationId] = useState('all');
  const [mtdProductType, setMtdProductType] = useState<AnalyticsProductType>('overall');
  const [mtdServiceType, setMtdServiceType] = useState('');
  const [mtdServiceCategory, setMtdServiceCategory] = useState('');

  const dailyRange = useMemo(() => {
    return dailyPreset === 'custom'
      ? normalizeCustomRange(dailyCustomFrom, dailyCustomTo)
      : getDateRange(dailyPreset, today);
  }, [dailyCustomFrom, dailyCustomTo, dailyPreset, today]);

  const mtdRange = useMemo(() => monthRange(mtdMonth, today), [mtdMonth, today]);

  const locations = useResource<ClinicNetworkOverview>('/api/clinics/locations?light=true');
  const locationOptions = useMemo(() => {
    const all = [...STATIC_LOCATIONS];
    for (const location of locations.data?.locations || []) {
      if (!all.some(item => item.id === location.id)) {
        all.push({ id: location.id, name: location.name });
      }
    }
    return all.map(location => ({ label: location.name, value: location.id }));
  }, [locations.data?.locations]);

  const dailyTherapistsPath = useMemo(() => {
    const params = new URLSearchParams({ from: dailyRange.from, to: dailyRange.to, location_id: dailyLocationId });
    return `/api/operations/daily-overview/therapists?${params.toString()}`;
  }, [dailyLocationId, dailyRange.from, dailyRange.to]);
  const dailyTherapists = useResource<Array<{ label: string; value: string }>>(dailyTherapistsPath);
  const dailyTherapistOptions = useMemo(() => [
    { label: 'All therapists', value: '' },
    ...(dailyTherapists.data || []),
  ], [dailyTherapists.data]);

  const dailyPath = useMemo(() => {
    const params = new URLSearchParams({
      from: dailyRange.from,
      location_id: dailyLocationId,
      to: dailyRange.to,
    });
    if (dailyTherapistId) params.set('therapist_id', dailyTherapistId);
    if (dailyServiceType) params.set('service_type', dailyServiceType);
    if (dailyServiceCategory) params.set('service_category', dailyServiceCategory);
    return `/api/operations/daily-overview?${params.toString()}`;
  }, [dailyLocationId, dailyRange.from, dailyRange.to, dailyServiceCategory, dailyServiceType, dailyTherapistId]);

  const mtdPath = useMemo(() => {
    const params = new URLSearchParams({
      from: mtdRange.from,
      location_id: mtdLocationId,
      product_type: mtdProductType,
      to: mtdRange.to,
    });
    if (mtdProductType !== 'product' && mtdServiceType) params.set('service_type', mtdServiceType);
    if (mtdProductType === 'service' && mtdServiceCategory) params.set('service_category', mtdServiceCategory);
    return `/api/analytics/daily-performance?${params.toString()}`;
  }, [mtdLocationId, mtdProductType, mtdRange.from, mtdRange.to, mtdServiceCategory, mtdServiceType]);

  const dailyReport = useResource<OperationsDailyOverview>(selectedPage === 'operations-daily' ? dailyPath : null);
  const mtdReport = useResource<DailyPerformance>(selectedPage === 'performance-daily' ? mtdPath : null);

  const activeLoading = selectedPage === 'operations-daily' ? dailyReport.loading : mtdReport.loading;
  const activeError = selectedPage === 'operations-daily' ? dailyReport.error : mtdReport.error;
  const canExport = !activeLoading && !activeError && (selectedPage === 'operations-daily' ? Boolean(dailyReport.data) : Boolean(mtdReport.data));

  function changePage(value: ExportPage) {
    setSelectedPage(value);
  }

  async function exportPdf() {
    if (!canExport) return;
    setPrinting(true);
    try {
      setHideNavigation(true);
      // Wait for DOM to adjust and hide navigation sidebar/headers
      await new Promise(resolve => window.setTimeout(resolve, 500));

      const element = document.querySelector('.pdf-export-print-area');
      if (!element) throw new Error('Print area not found');

      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');

      const rect = element.getBoundingClientRect();
      const scrollHeight = element.scrollHeight || rect.height;
      const canvas = await html2canvas(element as HTMLElement, {
        backgroundColor: '#f8f7fc',
        logging: false,
        scale: 2,
        useCORS: true,
        scrollX: 0,
        scrollY: 0,
        width: 1120,
        windowWidth: 1120,
        onclone: (doc) => {
          const printArea = doc.querySelector('.pdf-export-print-area') as HTMLElement;
          if (printArea) {
            printArea.style.width = '1120px';
            printArea.style.minWidth = '1120px';
            printArea.style.maxWidth = '1120px';
            printArea.style.height = 'auto';
            printArea.style.overflow = 'visible';
            
            let parent = printArea.parentElement;
            while (parent) {
              parent.style.height = 'auto';
              parent.style.minHeight = '0';
              parent.style.overflow = 'visible';
              parent = parent.parentElement;
            }
          }
        }
      });

      const imgData = canvas.toDataURL('image/png');
      const pdfPageWidth = 1120;
      const imgWidth = pdfPageWidth;
      const pdfPageHeight = (canvas.height * pdfPageWidth) / canvas.width;

      const orientation = pdfPageWidth >= pdfPageHeight ? 'landscape' : 'portrait';
      const pdf = new jsPDF({
        format: [pdfPageWidth, pdfPageHeight],
        orientation: orientation,
        unit: 'px',
      });

      pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, pdfPageHeight);

      pdf.save(`${selectedPage === 'operations-daily' ? 'daily-overview' : 'mtd-overview'}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setPrinting(false);
      setHideNavigation(false);
    }
  }

  return (
    <div className="space-y-5">
      <PrintStyles />
      {(printing || hideNavigation) && (
        <style jsx global>{`
          .dashboard-sidebar,
          .dashboard-shell > main > header,
          header {
            display: none !important;
          }
          .dashboard-shell {
            display: block !important;
            grid-template-columns: 1fr !important;
          }
          main {
            margin: 0 !important;
            padding: 0 !important;
          }
          ${printing ? `
            html, body, .dashboard-shell, main {
              height: auto !important;
              min-height: 0 !important;
              overflow: visible !important;
            }
            .pdf-export-print-area {
              width: 1120px !important;
              min-width: 1120px !important;
              max-width: 1120px !important;
              background: #f8f7fc !important;
              height: auto !important;
              min-height: 0 !important;
              overflow: visible !important;
            }
            .pdf-export-print-area .grid {
              display: grid !important;
            }
            .pdf-export-print-area .lg\\:grid-cols-5,
            .pdf-export-print-area .sm\\:grid-cols-2.lg\\:grid-cols-5 {
              grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
            }
            .pdf-export-print-area .lg\\:grid-cols-4,
            .pdf-export-print-area .sm\\:grid-cols-2.lg\\:grid-cols-4 {
              grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
            }
            .pdf-export-print-area .md\\:grid-cols-\\[1\\.05fr_1fr_1fr\\] {
              grid-template-columns: 1.05fr 1fr 1fr !important;
            }
            .pdf-export-print-area .md\\:row-span-2 {
              grid-row: span 2 / span 2 !important;
            }
            .pdf-export-print-area .lg\\:grid-cols-2,
            .pdf-export-print-area .xl\\:grid-cols-2,
            .pdf-export-print-area .2xl\\:grid-cols-2 {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            }
          ` : ''}
        `}</style>
      )}

      <section className="pdf-export-controls surface-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-black uppercase text-brand-primary">PDF Export</p>
            <h2 className="text-lg font-black text-brand-blackberry">Choose the report and filters</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="toolbar-button"
              onClick={() => setHideNavigation(prev => !prev)}
              type="button"
            >
              {hideNavigation ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              {hideNavigation ? 'Show Navigation' : 'Hide Navigation'}
            </button>
            <button className="toolbar-button-primary" disabled={!canExport || printing} onClick={exportPdf} type="button">
              {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {printing ? 'Preparing...' : 'Export PDF'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {exportPages.map(option => {
            const Icon = option.icon;
            const active = selectedPage === option.value;
            return (
              <button
                className={`rounded-lg border p-4 text-left transition ${
                  active
                    ? 'border-brand-primary bg-brand-pool/15 text-brand-blackberry shadow-sm'
                    : 'border-brand-border bg-white text-slate-600 hover:border-brand-primary hover:text-brand-blackberry'
                }`}
                key={option.value}
                onClick={() => changePage(option.value)}
                type="button"
              >
                <span className="flex items-center gap-2 text-sm font-black">
                  <Icon className="h-4 w-4 text-brand-primary" />
                  {option.label}
                </span>
                <span className="mt-1 block text-xs font-bold text-slate-500">{option.description}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="pdf-export-controls surface-panel p-4">
        {selectedPage === 'operations-daily' ? (
          <DailyFilters
            customFrom={dailyCustomFrom}
            customTo={dailyCustomTo}
            locationId={dailyLocationId}
            locationOptions={locationOptions}
            preset={dailyPreset}
            serviceCategory={dailyServiceCategory}
            serviceType={dailyServiceType}
            therapistId={dailyTherapistId}
            therapistOptions={dailyTherapistOptions}
            today={today}
            onDateChange={(preset, from, to) => {
              setDailyPreset(preset);
              setDailyCustomFrom(from);
              setDailyCustomTo(to);
            }}
            onLocationChange={setDailyLocationId}
            onServiceCategoryChange={setDailyServiceCategory}
            onServiceTypeChange={setDailyServiceType}
            onTherapistChange={setDailyTherapistId}
          />
        ) : (
          <MtdFilters
            locationId={mtdLocationId}
            locationOptions={locationOptions}
            month={mtdMonth}
            productType={mtdProductType}
            serviceCategory={mtdServiceCategory}
            serviceType={mtdServiceType}
            onLocationChange={setMtdLocationId}
            onMonthChange={setMtdMonth}
            onProductTypeChange={(value) => {
              setMtdProductType(value);
              if (value === 'product') {
                setMtdServiceType('');
                setMtdServiceCategory('');
              }
              if (value === 'overall') {
                setMtdServiceCategory('');
              }
            }}
            onServiceCategoryChange={(value) => {
              setMtdServiceCategory(value);
              if (value) setMtdProductType('service');
            }}
            onServiceTypeChange={setMtdServiceType}
          />
        )}
      </section>

      <section className="surface-panel overflow-hidden">
        <div className="pdf-export-controls flex flex-wrap items-center justify-between gap-3 border-b border-brand-border bg-white px-4 py-3">
          <div>
            <p className="text-xs font-black uppercase text-brand-primary">Preview</p>
            <h3 className="text-base font-black text-brand-blackberry">
              {selectedPage === 'operations-daily' ? 'Daily Overview' : 'MTD Overview'}
            </h3>
          </div>
          {activeLoading ? (
            <span className="status-pill bg-brand-lavender/35 text-brand-primary">Loading preview</span>
          ) : activeError ? (
            <span className="status-pill bg-clinic-red/10 text-clinic-red">Preview error</span>
          ) : (
            <span className="status-pill bg-clinic-green/10 text-clinic-green">Ready to export</span>
          )}
        </div>

        <div className="pdf-export-print-area bg-brand-surface p-5">
          <ReportHeader
            subtitle={selectedPage === 'operations-daily'
              ? `${displayDate(dailyRange.from)} to ${displayDate(dailyRange.to)}`
              : `${displayMonth(mtdMonth)} (${displayDate(mtdRange.from)} to ${displayDate(mtdRange.to)})`}
            title={selectedPage === 'operations-daily' ? 'Daily Overview' : 'MTD Overview'}
          />
          {activeLoading ? (
            <LoadingPreview />
          ) : activeError ? (
            <ErrorPreview error={activeError} />
          ) : selectedPage === 'operations-daily' && dailyReport.data ? (
            <DailyPreview data={dailyReport.data} />
          ) : selectedPage === 'performance-daily' && mtdReport.data ? (
            <MtdPreview data={mtdReport.data} />
          ) : null}
        </div>
      </section>

      {hideNavigation && (
        <button
          className="pdf-export-controls fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-brand-primary px-4 py-2.5 text-xs font-black text-white shadow-soft hover:bg-brand-blackberry active:scale-[0.98] transition"
          onClick={() => setHideNavigation(false)}
          type="button"
        >
          <Eye className="h-4 w-4" />
          Show Navigation
        </button>
      )}
    </div>
  );
}

function DailyFilters({
  customFrom,
  customTo,
  locationId,
  locationOptions,
  onDateChange,
  onLocationChange,
  onServiceCategoryChange,
  onServiceTypeChange,
  onTherapistChange,
  preset,
  serviceCategory,
  serviceType,
  therapistId,
  therapistOptions,
  today,
}: {
  customFrom: string;
  customTo: string;
  locationId: string;
  locationOptions: Array<{ label: string; value: string }>;
  onDateChange: (preset: DateRangePreset, from: string, to: string) => void;
  onLocationChange: (value: string) => void;
  onServiceCategoryChange: (value: string) => void;
  onServiceTypeChange: (value: string) => void;
  onTherapistChange: (value: string) => void;
  preset: DateRangePreset;
  serviceCategory: string;
  serviceType: string;
  therapistId: string;
  therapistOptions: Array<{ label: string; value: string }>;
  today: string;
}) {
  return (
    <>
      <div className="mb-3">
        <p className="text-xs font-black uppercase text-brand-primary">Daily Overview filters</p>
        <h3 className="text-lg font-black text-brand-blackberry">Choose all details for Daily Overview</h3>
      </div>
      <div className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-5">
        <DateRangePicker
          customFrom={customFrom}
          customTo={customTo}
          onChange={onDateChange}
          preset={preset}
          todayVal={today}
        />
        <CustomSelect icon={Building2} label="Clinic location" onChange={onLocationChange} options={locationOptions} value={locationId} />
        <CustomSelect icon={UserRoundCheck} label="Therapist" onChange={onTherapistChange} options={therapistOptions} value={therapistId} />
        <CustomSelect icon={ClipboardList} label="Service type" onChange={onServiceTypeChange} options={serviceTypeOptions} value={serviceType} />
        <CustomSelect icon={ClipboardList} label="Service category" onChange={onServiceCategoryChange} options={serviceCategoryOptions} value={serviceCategory} />
      </div>
    </>
  );
}

function MtdFilters({
  locationId,
  locationOptions,
  month,
  onLocationChange,
  onMonthChange,
  onProductTypeChange,
  onServiceCategoryChange,
  onServiceTypeChange,
  productType,
  serviceCategory,
  serviceType,
}: {
  locationId: string;
  locationOptions: Array<{ label: string; value: string }>;
  month: string;
  onLocationChange: (value: string) => void;
  onMonthChange: (value: string) => void;
  onProductTypeChange: (value: AnalyticsProductType) => void;
  onServiceCategoryChange: (value: string) => void;
  onServiceTypeChange: (value: string) => void;
  productType: AnalyticsProductType;
  serviceCategory: string;
  serviceType: string;
}) {
  return (
    <>
      <div className="mb-3">
        <p className="text-xs font-black uppercase text-brand-primary">MTD Overview filters</p>
        <h3 className="text-lg font-black text-brand-blackberry">Choose all details for MTD Overview</h3>
      </div>
      <div className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-5">
        <label className="field-label">
          Month
          <span className="relative">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="field pl-10" onChange={event => onMonthChange(event.target.value)} type="month" value={month} />
          </span>
        </label>
        <CustomSelect icon={Building2} label="Clinic location" onChange={onLocationChange} options={locationOptions} value={locationId} />
        <CustomSelect icon={Tag} label="Product type" onChange={value => onProductTypeChange(value as AnalyticsProductType)} options={productTypeOptions} value={productType} />
        <CustomSelect icon={ClipboardList} label="Service type" onChange={onServiceTypeChange} options={serviceTypeOptions} value={productType === 'product' ? '' : serviceType} />
        <CustomSelect icon={ClipboardList} label="Service category" onChange={onServiceCategoryChange} options={serviceCategoryOptions} value={productType === 'service' ? serviceCategory : ''} />
      </div>
    </>
  );
}

function ReportHeader({ subtitle, title }: { subtitle: string; title: string }) {
  return (
    <div className="mb-5">
      <p className="text-xs font-black uppercase text-brand-primary">Physio &amp; Rehab Center</p>
      <h2 className="text-2xl font-black text-brand-blackberry">{title}</h2>
      <p className="text-sm font-bold text-slate-500">{subtitle}</p>
    </div>
  );
}

function DailyPreview({ data }: { data: OperationsDailyOverview }) {
  return (
    <div className="space-y-5">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard detail={`vs ${money(data.kpis.average_daily_revenue_target)} avg daily target`} icon={CircleDollarSign} label="Actual revenue" tone="green" value={money(data.kpis.actual_revenue)} />
        <MetricCard detail={`vs ${number(data.kpis.average_daily_sessions_target, 1)} avg daily target`} icon={Gauge} label="Actual # sessions sold" tone="blue" value={number(data.kpis.actual_sessions_sold, 1)} />
        <MetricCard icon={Activity} label="Delivered Sessions" tone="blue" value={number(data.kpis.delivered_sessions)} />
        <MetricCard icon={UserPlus} label="New Clients" tone="green" value={number(data.kpis.new_clients)} />
        <MetricCard icon={Users} label="Existing Clients" tone="amber" value={number(data.kpis.repeat_clients)} />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <DoughnutPanel
          colors={['#3BB5FF', '#003399']}
          rows={[
            { label: 'New Clients', value: data.kpis.new_clients },
            { label: 'Existing Clients', value: data.kpis.repeat_clients },
          ]}
          title="Delivered Sessions by client type"
          unit="clients"
        />
        <DoughnutPanel colorMap={CLIENT_SOURCE_COLORS} rows={data.client_source_distribution} title="Delivered Sessions by client sources" unit="clients" />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <DoughnutPanel
          colorMap={CLIENT_TYPE_MTD_COLORS}
          rows={data.client_type_sessions_distribution || []}
          title="Sales by Client Mix"
          unit="revenue"
          valueType="revenue-sessions"
        />
        <DoughnutPanel
          colorMap={CLIENT_SOURCE_COLORS}
          rows={data.new_client_sources_distribution || []}
          title="New Client Sales by Sources"
          unit="revenue"
          valueType="revenue-sessions"
        />
      </section>
      <StackedTherapistPanel data={data.service_category_by_therapist} />
      <AppointmentDensityPanel data={data.appointment_density || []} />
    </div>
  );
}

function MtdPreview({ data }: { data: DailyPerformance }) {
  const monthDays = daysInSelectedMonth(data.date_range.to);
  const avgDailySalesTarget = monthDays ? data.sales.month_target / monthDays : 0;
  const avgDailyVolumeTarget = monthDays ? data.sessions.month_target / monthDays : 0;
  const salesRows = calendarRows(data.date_range.to, data.sales_trend);
  const sessionRows = calendarRows(data.date_range.to, data.sessions_trend);

  return (
    <div className="space-y-5">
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
      <section className="grid gap-4 lg:grid-cols-2">
        <DoughnutPanel colors={Object.values(PACKAGE_DISTRIBUTION_COLORS)} rows={data.service_type_distribution} title="Service Type Distribution, MTD" unit="sessions" />
        <DoughnutPanel colors={Object.values(PACKAGE_DISTRIBUTION_COLORS)} rows={data.service_category_distribution} title="Service Category Distribution, MTD" unit="sessions" />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <DoughnutPanel
          rows={data.client_sources_distribution || []}
          title="Client Sources, MTD"
          unit="sessions"
          valueType="sessions-revenue"
        />
        <DoughnutPanel
          rows={data.package_distribution || []}
          title="Package Distribution, MTD"
          unit="sessions"
          valueType="sessions-revenue"
        />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <DoughnutPanel
          colorMap={CLIENT_TYPE_MTD_COLORS}
          rows={data.client_type_sessions_distribution || []}
          title="Client Type Contribution, MTD"
          unit="sessions"
          valueType="sessions-revenue"
        />
        <DoughnutPanel
          colorMap={CLIENT_SOURCE_COLORS}
          rows={data.new_client_sources_distribution || []}
          title="New Client Sources, MTD"
          unit="sessions"
          valueType="sessions-revenue"
        />
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <CumulativePanel dailyTrend={data.sales_trend} title="Cumulative sales pacing" totalTarget={data.sales.month_target} unit="money" toDate={data.date_range.to} />
        <CumulativePanel dailyTrend={data.sessions_trend} title="Cumulative volume pacing" totalTarget={data.sessions.month_target} unit="number" toDate={data.date_range.to} />
      </section>
      <section className="grid gap-4">
        <SeriesPanel averageTarget={avgDailySalesTarget} rows={salesRows} title="Daily sales" unit="money" />
        <SeriesPanel averageTarget={avgDailyVolumeTarget} rows={sessionRows} title="Daily volume" unit="number" />
      </section>
    </div>
  );
}

function MetricCard({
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
    <article className="surface-panel pdf-avoid-break p-4 flex flex-col justify-between h-full min-h-[140px]">
      <div>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-lavender/40 text-brand-primary">
          <Icon className="h-4 w-4" />
        </span>
        <p className="mt-4 text-xs font-black uppercase text-slate-500 tracking-wide">{label}</p>
        <p className="mt-1 break-words text-2xl font-black text-brand-blackberry">{value}</p>
      </div>
      {detail ? (
        <p className="mt-3 text-xs font-bold text-slate-500 pt-2 border-t border-brand-border/45">{detail}</p>
      ) : null}
    </article>
  );
}

type PerformanceKpiItem = {
  achievedPercent?: number;
  detail?: string;
  label: string;
  tone?: 'positive' | 'negative';
  value: string;
};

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
    <article className="surface-panel pdf-avoid-break overflow-hidden">
      <div className="flex items-center gap-3 border-b border-brand-border p-4">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-lavender/40 text-brand-primary">
          <Icon className="h-4 w-4" />
        </span>
        <h3 className="text-lg font-black text-brand-primary">{title}</h3>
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

function DoughnutPanel({
  colorMap,
  colors,
  rows,
  title,
  unit,
  pctOnly = false,
  valueType = 'sessions',
}: {
  colorMap?: Record<string, string>;
  colors?: string[];
  rows: DistributionMetric[];
  title: string;
  unit: string;
  pctOnly?: boolean;
  valueType?: 'sessions' | 'amount' | 'sessions-revenue' | 'revenue-sessions';
}) {
  const getRowValue = (row: DistributionMetric) => valueType === 'revenue-sessions' ? (row.revenue || 0) : row.value;
  const chartRows = rows.filter(row => getRowValue(row) > 0);
  const chartColors = chartRows.map((row, index) => colors?.[index] || distributionColor(row.label, index, colorMap));
  const total = chartRows.reduce((sum, row) => sum + Number(getRowValue(row)), 0);
  const data = {
    labels: chartRows.map(row => row.label),
    datasets: [{ backgroundColor: chartColors, borderColor: '#FFFFFF', borderWidth: 3, data: chartRows.map(row => getRowValue(row)) }],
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
          const valNum = Number(value) || 0;
          const totalNum = Number(total) || 0;
          if (!valNum || valNum < (totalNum * 0.05)) return;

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
          
          const pct = safeChartPercent(valNum, totalNum);
          const labelText = pctOnly
            ? percent(pct)
            : valueType === 'revenue-sessions'
              ? `${number(valNum)} (${percent(pct)})`
              : `${number(valNum)} (${percent(pct)})`;

          ctx.font = 'bold 12px Inter, sans-serif';
          ctx.fillText(labelText, labelX, labelY);
        });
      });
      ctx.restore();
    }
  };

  const options = {
    animation: false as const,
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
            const pct = percent(safeChartPercent(value, total));
            const row = chartRows[context.dataIndex];
            if (valueType === 'revenue-sessions') {
              const sessionsStr = row && 'value' in row && row.value !== undefined && row.value > 0
                ? ` - ${number(row.value)} sessions sold`
                : '';
              return `${context.label}: ${number(value)} (${pct})${sessionsStr}`;
            }
            if (valueType === 'sessions-revenue') {
              const revStr = row && 'revenue' in row && row.revenue !== undefined
                ? ` - ${money(row.revenue)}`
                : '';
              return `${context.label}: ${number(value)} ${unit} (${pct})${revStr}`;
            }
            if (valueType === 'amount') {
              const sessionsStr = row && 'sessions' in row && row.sessions !== undefined
                ? ` - ${number(row.sessions)} sessions`
                : '';
              return `${context.label}: ${money(value)} (${pct})${sessionsStr}`;
            }
            return `${context.label}: ${number(value)} ${unit} (${pct})`;
          },
        },
      },
    },
    responsive: true,
  };

  return (
    <article className="surface-panel pdf-avoid-break p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {chartRows.length ? (
        <div className="mt-3 h-[290px] pdf-chart">
          <Chart data={data} options={options} type="doughnut" plugins={[sliceLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No distribution data in this period." />
      )}
    </article>
  );
}

function StackedTherapistPanel({ data }: { data: OperationsDailyOverview['service_category_by_therapist'] }) {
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
        ctx.font = 'bold 9px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        meta.data.forEach((element: any, index: number) => {
          const value = Number(dataset.data[index]) || 0;
          if (!value) return;
          const props = element.getProps(['x', 'y', 'base', 'width'], true);
          const height = Math.abs(props.base - props.y);
          if (height < 12 || props.width < 12) return;
          ctx.fillText(number(value), props.x, props.y + (props.base - props.y) / 2);
        });
      });
      ctx.restore();
    },
  };

  const chartData = {
    labels: data.therapists,
    datasets: data.categories.map((category, index) => ({
      backgroundColor: DEFAULT_DISTRIBUTION_COLORS[index % DEFAULT_DISTRIBUTION_COLORS.length],
      borderColor: '#FFFFFF',
      borderWidth: 1.5,
      data: category.values,
      label: category.label,
    })),
  };
  const options = {
    animation: false as const,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { boxHeight: 12, boxWidth: 12, color: '#2C2A4A', font: { weight: 'bold' as const }, usePointStyle: true },
        position: 'bottom' as const,
      },
    },
    responsive: true,
    scales: {
      x: { grid: { display: false }, stacked: true },
      y: { beginAtZero: true, stacked: true, ticks: { precision: 0 } },
    },
  };

  return (
    <article className="surface-panel pdf-avoid-break p-4">
      <h3 className="text-lg font-black text-brand-primary">Service Category by Therapist</h3>
      {data.therapists.length ? (
        <div className="mt-3 h-[320px] pdf-chart">
          <Chart data={chartData} options={options} type="bar" plugins={[barValueLabelsPlugin]} />
        </div>
      ) : (
        <EmptyRows label="No service category distribution data in this period." />
      )}
    </article>
  );
}

function AppointmentDensityPanel({ data }: { data: OperationsDailyOverview['appointment_density'] }) {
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
    <article className="surface-panel pdf-avoid-break p-4">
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

function CumulativePanel({
  dailyTrend,
  title,
  totalTarget,
  unit,
  toDate,
}: {
  dailyTrend: Array<{ date: string; value: number }>;
  title: string;
  totalTarget: number;
  unit: 'money' | 'number';
  toDate: string;
}) {
  const { calendarDates, dailyTargetMap } = useMemo(() => {
    const toDateObj = new Date(`${toDate}T00:00:00`);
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

  const formatter = unit === 'money' ? compactMoney : (value: number) => number(value);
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
      },
    ],
  };

  const options = {
    animation: false as const,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' as const } },
    responsive: true,
    scales: { y: { beginAtZero: true, ticks: { callback: (value: string | number) => formatter(Number(value)) } } },
  };

  return (
    <article className="surface-panel pdf-avoid-break p-4">
      <h3 className="text-lg font-black text-brand-primary">{title}</h3>
      {actuals.length ? (
        <div className="mt-3 h-[260px] pdf-chart">
          <Chart data={chartData} options={options} type="line" />
        </div>
      ) : <EmptyRows label="No pacing data in this period." />}
    </article>
  );
}

function SeriesPanel({
  averageTarget = 0,
  rows,
  title,
  unit,
}: {
  averageTarget?: number;
  rows: Array<{ label: string; value: number }>;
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

  const targetLabel = title === 'Daily sales' ? 'Avg target daily sales' : 'Avg target daily volume';
  const actualLabel = title === 'Daily sales' ? 'Avg actual daily sales' : 'Avg actual daily volume';

  return (
    <article className="surface-panel pdf-avoid-break p-4">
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
              {actualLabel}: {averageValueLabel(averageActual)}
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
                className="min-h-[16px] w-full min-w-0 flex-1 text-center text-[8px] font-black text-brand-primary sm:text-[9px] md:text-xs"
                key={`value-${row.label}`}
              >
                {row.value > 0 ? compactLabel(row.value) : ''}
              </span>
            ))}
          </div>
          <div className="relative mt-1 h-[130px] pdf-series-chart">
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
                    className="w-full rounded-t bg-brand-primary"
                    style={{ height: `${row.value > 0 ? Math.max((row.value / max) * 100, 4) : 0}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1 flex justify-between gap-1.5 overflow-hidden">
            {rows.map(row => (
              <p className="w-full min-w-0 flex-1 text-center text-[8px] font-black text-slate-500 sm:text-[9px] md:text-xs" key={row.label}>
                {parseInt(row.label.slice(8, 10), 10)}
              </p>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

function LoadingPreview() {
  return (
    <div className="surface-panel grid min-h-[220px] place-items-center p-5 text-sm font-bold text-slate-500">
      <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading preview...</span>
    </div>
  );
}

function ErrorPreview({ error }: { error: DashboardApiError }) {
  return <div className="surface-panel p-5 text-sm font-bold text-slate-600">{error.message}</div>;
}

function EmptyRows({ label }: { label: string }) {
  return <p className="rounded-lg border border-dashed border-brand-border bg-brand-surface p-4 text-sm font-bold text-slate-500">{label}</p>;
}

function PrintStyles() {
  return (
    <style jsx global>{`
      @media print {
        @page {
          margin: 8mm;
          size: A4 landscape;
        }

        html,
        body {
          background: #f8f7fc !important;
        }

        /* Hide dashboard shell headers/sidebar completely to avoid overlaps */
        .dashboard-sidebar,
        .dashboard-shell > main > header,
        header {
          display: none !important;
        }

        /* Reset dashboard grid to full page width */
        .dashboard-shell {
          display: block !important;
        }

        body * {
          visibility: hidden !important;
        }

        .pdf-export-print-area,
        .pdf-export-print-area * {
          visibility: visible !important;
        }

        .pdf-export-print-area {
          background: transparent !important;
          left: 0 !important;
          padding: 0 !important;
          position: absolute !important;
          top: 0 !important;
          width: 100% !important;
        }

        .pdf-export-controls {
          display: none !important;
        }

        .pdf-export-print-area,
        .pdf-export-print-area * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }

        /* Enforce desktop grids during printing to keep columns side-by-side */
        .pdf-export-print-area .grid {
          display: grid !important;
        }
        
        /* KPI cards: Daily (5 cols) */
        .pdf-export-print-area .lg\:grid-cols-5,
        .pdf-export-print-area .sm\:grid-cols-2.lg\:grid-cols-5 {
          grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
        }
        
        /* KPI cards: MTD (4 cols) */
        .pdf-export-print-area .lg\:grid-cols-4,
        .pdf-export-print-area .sm\:grid-cols-2.lg\:grid-cols-4 {
          grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        }

        /* KPI cards: MTD (3 cols grid layout with row-spanning) */
        .pdf-export-print-area .md\:grid-cols-\[1\.05fr_1fr_1fr\] {
          grid-template-columns: 1.05fr 1fr 1fr !important;
        }
        .pdf-export-print-area .md\:row-span-2 {
          grid-row: span 2 / span 2 !important;
        }
        
        /* Panels / Charts (2 cols) */
        .pdf-export-print-area .lg\:grid-cols-2,
        .pdf-export-print-area .xl\:grid-cols-2,
        .pdf-export-print-area .2xl\:grid-cols-2 {
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        }

        .pdf-export-print-area .surface-panel,
        .pdf-avoid-break {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
      }
    `}</style>
  );
}

const productTypeOptions = [
  { label: 'Overall', value: 'overall' },
  { label: 'Service', value: 'service' },
  { label: 'Product', value: 'product' },
];

const serviceTypeOptions = [
  { label: 'All service types', value: '' },
  { label: 'At Center', value: 'At Center' },
  { label: 'At Home', value: 'At Home' },
  { label: 'Onsite', value: 'Onsite' },
];

const serviceCategoryOptions = [
  { label: 'All service categories', value: '' },
  ...serviceCategories.map(category => ({ label: category, value: category })),
];

function monthRange(month: string, today: string) {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const current = new Date();
  const isCurrentMonth = today.slice(0, 7) === month;
  const from = `${month}-01`;
  const to = isCurrentMonth
    ? today
    : toDateInput(new Date(year, monthIndex + 1, 0));
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) return { from: today, to: today };
  return { from, to };
}

function calendarRows(to: string, trend: Array<{ date: string; value: number }>) {
  const year = Number(to.slice(0, 4));
  const month = Number(to.slice(5, 7)) - 1;
  const dayLimit = Number(to.slice(8, 10));
  const trendMap = new Map(trend.map(row => [row.date, row.value]));
  return Array.from({ length: dayLimit }, (_item, index) => {
    const day = index + 1;
    const label = toDateInput(new Date(year, month, day));
    return { label, value: trendMap.get(label) || 0 };
  });
}

function daysInSelectedMonth(value: string) {
  return new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)), 0).getDate();
}

function displayDate(value: string) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
}

function displayMonth(value: string) {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  if (!Number.isFinite(year) || !Number.isFinite(month)) return value;
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
}

function hourLabel(hour: number) {
  if (hour === 12) return '12 PM';
  return hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
}

function money(value: number) {
  return new Intl.NumberFormat('en-MY', { currency: 'MYR', maximumFractionDigits: 0, style: 'currency' }).format(value || 0).replace(/^MYR\s?/, 'RM ');
}

function compactMoney(value: number) {
  return new Intl.NumberFormat('en-US', { compactDisplay: 'short', maximumFractionDigits: 1, notation: 'compact' }).format(value || 0);
}

function number(value: number, digits = 0) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value || 0);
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
  return colorMap?.[key] || CHART_COLORS[index % CHART_COLORS.length];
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

function signedPercent(value: number) {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${percent(value)}`;
}

function kpiToneClass(tone?: 'positive' | 'negative') {
  if (tone === 'positive') return 'text-clinic-green';
  if (tone === 'negative') return 'text-clinic-red';
  return '';
}

function achievementBadgeClass(value: number) {
  if (value < 100) return 'bg-clinic-red/15 text-clinic-red border border-clinic-red/25';
  return 'bg-clinic-green/15 text-clinic-green border border-clinic-green/25';
}
