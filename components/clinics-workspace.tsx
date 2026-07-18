'use client';

import { Activity, ArrowRightLeft, Building2, CalendarRange, UserRoundCheck, Eye } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CustomSelect } from './custom-select';
import { Chart as ChartJS, registerables } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import {
  ClinicBookingPoint,
  ClinicBookings,
  ClinicGranularity,
  ClinicLocationSummary,
  ClinicNetworkOverview,
  ClinicTherapistUtilization,
  ClinicUtilization,
} from '../types/clinics';
import { useResource } from './dashboard-api';

ChartJS.register(...registerables);

export default function ClinicsWorkspace() {
  const [from, setFrom] = useState(() => localIso(new Date()));
  const [to, setTo] = useState(() => localIso(addDays(new Date(), 6)));
  const [granularity, setGranularity] = useState<ClinicGranularity>('day');
  const [locationId, setLocationId] = useState<string>('all');
  const rangeParams = new URLSearchParams({ from, to });
  const network = useResource<ClinicNetworkOverview>(`/api/clinics/locations?${rangeParams.toString()}`);

  const visibleLocations = useMemo(() => {
    const apiLocations = network.data?.locations || [];
    const sorted = [...apiLocations].sort((a, b) => a.name.localeCompare(b.name));
    const list = [{ id: 'all', name: 'All Locations' }];
    for (const loc of sorted) {
      if (!list.some(item => item.id === loc.id)) {
        list.push({ id: loc.id, name: loc.name });
      }
    }
    return list;
  }, [network.data?.locations]);

  const granularityOptions = useMemo(() => [
    { label: 'Day', value: 'day' },
    { label: 'Week', value: 'week' },
    { label: 'Month', value: 'month' },
  ], []);

  const locationOptions = useMemo(() => {
    return visibleLocations.map(loc => ({ label: loc.name, value: loc.id }));
  }, [visibleLocations]);

  const detailParams = new URLSearchParams({ from, to, granularity });
  if (locationId) detailParams.set('location_id', locationId);
  const bookings = useResource<ClinicBookings>(locationId ? `/api/clinics/bookings?${detailParams.toString()}` : null);
  const utilizationParams = new URLSearchParams({ from, to });
  if (locationId) utilizationParams.set('location_id', locationId);
  const utilization = useResource<ClinicUtilization>(locationId ? `/api/clinics/utilization?${utilizationParams.toString()}` : null);

  // Compute selected summary. If locationId is 'all', we aggregate summary metrics across all locations.
  const selectedSummary = useMemo(() => {
    if (!network.data?.locations) return null;
    if (locationId === 'all') {
      const combinedTotals = network.data.locations.reduce(
        (acc, curr) => ({
          bookings: acc.bookings + curr.bookings,
          completed: acc.completed + curr.completed,
          cancelled: acc.cancelled + curr.cancelled,
          no_show: acc.no_show + curr.no_show,
          therapist_count: acc.therapist_count + curr.therapist_count,
          capacity_slots: acc.capacity_slots + curr.capacity_slots,
          available_slots: acc.available_slots + curr.available_slots,
        }),
        { bookings: 0, completed: 0, cancelled: 0, no_show: 0, therapist_count: 0, capacity_slots: 0, available_slots: 0 }
      );
      return {
        id: 'all',
        name: 'All Locations',
        address: null,
        timezone: null,
        ...combinedTotals,
        booking_pressure_rate: combinedTotals.capacity_slots ? Math.round((combinedTotals.bookings / combinedTotals.capacity_slots) * 100) : 0,
        completed_utilization_rate: combinedTotals.capacity_slots ? Math.round((combinedTotals.completed / combinedTotals.capacity_slots) * 100) : 0,
      } as ClinicLocationSummary;
    }
    return network.data.locations.find(location => location.id === locationId);
  }, [network.data?.locations, locationId]);

  const alternatives = useMemo(() => {
    if (!selectedSummary || locationId === 'all') return [];
    return (network.data?.locations || [])
      .filter(location => location.id !== selectedSummary.id && location.available_slots > 0)
      .sort((a, b) => a.booking_pressure_rate - b.booking_pressure_rate)
      .slice(0, 3);
  }, [network.data?.locations, selectedSummary, locationId]);

  return (
    <div className="grid gap-4">
      {/* Redesigned filter component styled like the performance page filter */}
      <section className="surface-panel p-4">
        <div className="mb-3 text-xs font-black uppercase text-brand-primary">Filter</div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label className="field-label">
            From
            <input className="field normal-case" onChange={event => setFrom(event.target.value)} type="date" value={from} />
          </label>
          <label className="field-label">
            To
            <input className="field normal-case" onChange={event => setTo(event.target.value)} type="date" value={to} />
          </label>
          <CustomSelect
            label="View"
            value={granularity}
            onChange={(val) => setGranularity(val as ClinicGranularity)}
            options={granularityOptions}
            icon={Eye}
          />
          <CustomSelect
            label="Clinic location"
            value={locationId}
            onChange={setLocationId}
            options={locationOptions}
            icon={Building2}
          />
        </div>
      </section>

      {network.loading && !network.data ? <NoticePanel label="Loading clinic network..." loading /> : null}
      {network.error ? <NoticePanel label={network.error.message} /> : null}

      {selectedSummary && selectedSummary.booking_pressure_rate >= 85 ? (
        <PressurePanel alternatives={alternatives} selected={selectedSummary} />
      ) : null}

      {/* Bookings Bar Chart on its own full-width row */}
      {locationId ? (
        <BookingTrend 
          bookings={bookings.data} 
          error={bookings.error?.message} 
          loading={bookings.loading} 
          utilization={utilization.data}
          from={from}
          to={to}
        />
      ) : null}

      {/* Summary and Therapist Utilization side-by-side on the same row */}
      {selectedSummary ? (
        <section className="grid gap-4 lg:grid-cols-[1fr_2.5fr]">
          <LocationSummary summary={selectedSummary} />
          <TherapistUtilization utilization={utilization.data} error={utilization.error?.message} loading={utilization.loading} />
        </section>
      ) : null}
    </div>
  );
}

function LocationSummary({ summary }: { summary: ClinicLocationSummary }) {
  return (
    <article className="surface-panel p-4 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-start justify-between gap-3">
          <PanelTitle icon={Building2} label="Operations" title="Summary" />
          <PressureBadge value={summary.booking_pressure_rate} />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-3">
          <div className="rounded-lg border border-brand-border bg-brand-surface p-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-black uppercase text-slate-500">Bookings</p>
              <p className="mt-1 text-2xl font-black text-brand-blackberry">{summary.bookings}</p>
            </div>
          </div>
          <div className="rounded-lg border border-brand-border bg-brand-surface p-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-black uppercase text-slate-500">Therapists</p>
              <p className="mt-1 text-2xl font-black text-brand-blackberry">{summary.therapist_count}</p>
            </div>
          </div>
          <div className="rounded-lg border border-brand-border bg-brand-surface p-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-black uppercase text-slate-500">Open slots</p>
              <p className="mt-1 text-2xl font-black text-brand-blackberry">{summary.available_slots}</p>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-6 border-t border-brand-border pt-4 text-xs font-bold text-slate-500">
        Booking pressure indicates how busy the center is relative to maximum practitioner capacity.
      </div>
    </article>
  );
}

function PressurePanel({
  alternatives,
  selected,
}: {
  alternatives: ClinicLocationSummary[];
  selected: ClinicLocationSummary;
}) {
  return (
    <section className="surface-panel grid gap-3 border-clinic-amber/30 bg-amber-50/70 p-4 xl:grid-cols-[auto_1fr] xl:items-center">
      <span className="grid h-11 w-11 place-items-center rounded-lg bg-white text-clinic-amber">
        <ArrowRightLeft className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-black text-brand-blackberry">{selected.name} is running at high booking pressure.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {alternatives.length ? alternatives.map(location => (
            <span className="status-pill bg-white text-brand-blackberry" key={location.id}>
              {location.name}: {location.available_slots} open slots
            </span>
          )) : <span className="text-sm font-bold text-slate-600">No lower-pressure clinic is visible in this view.</span>}
        </div>
      </div>
    </section>
  );
}

function parseSafeDate(value: string): Date {
  if (!value) return new Date();
  const parts = value.split('T')[0].split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2] || '1', 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return new Date();
  return new Date(year, month - 1, day);
}

function getDaysInPeriod(periodStartStr: string, granularity: ClinicGranularity, fromStr: string, toStr: string): number {
  const periodStart = parseSafeDate(periodStartStr);
  const fromDate = parseSafeDate(fromStr);
  const toDate = parseSafeDate(toStr);

  let periodEnd = new Date(periodStart);
  if (granularity === 'day') {
    periodEnd.setDate(periodStart.getDate() + 1);
  } else if (granularity === 'week') {
    periodEnd.setDate(periodStart.getDate() + 7);
  } else if (granularity === 'month') {
    periodEnd.setMonth(periodStart.getMonth() + 1);
  }

  const intersectStart = periodStart < fromDate ? fromDate : periodStart;
  const nextToDate = new Date(toDate);
  nextToDate.setDate(toDate.getDate() + 1);
  const intersectEnd = periodEnd > nextToDate ? nextToDate : periodEnd;

  const ms = intersectEnd.getTime() - intersectStart.getTime();
  if (ms <= 0) return 0;
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

function BookingTrend({
  bookings,
  error,
  loading,
  utilization,
  from,
  to,
}: {
  bookings: ClinicBookings | null;
  error?: string;
  loading: boolean;
  utilization: ClinicUtilization | null;
  from: string;
  to: string;
}) {
  if (loading) return <NoticePanel label="Loading bookings..." loading />;
  if (error) return <NoticePanel label={error} />;
  if (!bookings) return <NoticePanel label="Select a clinic to see bookings." />;

  // Compute daily capacity to scale per period point
  const totalDays = countRangeDays({ from, to });
  const capacityPerDay = utilization ? (utilization.clinic.capacity_slots / totalDays) : 0;

  const labels = bookings.trend.map(point => point.label);
  const bookingsData = bookings.trend.map(point => point.bookings);
  const capacityData = bookings.trend.map(point => {
    const daysInPeriod = getDaysInPeriod(point.period_start, bookings.granularity, from, to);
    return Math.round(capacityPerDay * daysInPeriod);
  });

  const utilizationRateData = bookings.trend.map((point, index) => {
    const bookingsCount = point.bookings;
    const capacityCount = capacityData[index];
    if (!capacityCount) return 0;
    return Math.round((bookingsCount / capacityCount) * 100);
  });

  const maxCapacity = Math.max(...capacityData, 1);
  const maxUtilization = Math.max(...utilizationRateData, 100);

  // Set the left Y-axis max exactly to maxCapacity (scaled if utilization exceeds 100%)
  const yMax = maxUtilization > 100 ? Math.round(maxCapacity * (maxUtilization / 100)) : maxCapacity;
  // Set the right Y-axis max exactly to 100% (scaled if utilization exceeds 100%)
  const y1Max = maxUtilization > 100 ? maxUtilization : 100;

  // Determine optimal number of equal intervals (either 4 or 5) to keep steps clean
  let N = 5;
  if (yMax % 4 === 0 && yMax % 5 !== 0) {
    N = 4;
  }
  const yStepSize = yMax / N;
  const y1StepSize = y1Max / N;

  const chartData = {
    labels,
    datasets: [
      {
        type: 'line' as const,
        label: 'Utilization Rate',
        data: utilizationRateData,
        borderColor: '#9079D6', // brand-purple (Option A)
        backgroundColor: '#9079D6',
        borderWidth: 2,
        pointBackgroundColor: '#9079D6',
        pointRadius: 3,
        pointHoverRadius: 5,
        fill: false,
        order: 1, // Draw line in front
        yAxisID: 'y1',
      },
      {
        type: 'bar' as const,
        label: 'Bookings',
        data: bookingsData,
        backgroundColor: '#003399', // brand-primary
        borderRadius: 4,
        barPercentage: 0.8,
        categoryPercentage: 0.8,
        grouped: false,
        order: 2, // Draw bookings bar in front of capacity bar
        yAxisID: 'y',
      },
      {
        type: 'bar' as const,
        label: 'Capacity (Max Bookings)',
        data: capacityData,
        backgroundColor: '#E8E3F2', // brand-border (soft light grey/purple)
        borderRadius: 4,
        barPercentage: 0.8,
        categoryPercentage: 0.8,
        grouped: false,
        order: 3, // Draw capacity bar in the background
        yAxisID: 'y',
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        labels: {
          color: '#2C2A4A',
          boxHeight: 12,
          boxWidth: 12,
          font: { weight: 'bold' as const },
        },
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const value = context.raw || 0;
            if (context.dataset.yAxisID === 'y1') {
              return `${context.dataset.label}: ${value}%`;
            }
            return `${context.dataset.label}: ${value} bookings`;
          },
        },
      },
    },
    scales: {
      y: {
        type: 'linear' as const,
        display: true,
        position: 'left' as const,
        beginAtZero: true,
        max: yMax,
        grid: {
          color: '#E8E3F2',
        },
        ticks: {
          color: '#2C2A4A',
          font: { weight: 'bold' as const },
          stepSize: yStepSize,
          callback(value: any) {
            return Number.isInteger(value) ? value : value.toFixed(1);
          },
        },
      },
      y1: {
        type: 'linear' as const,
        display: true,
        position: 'right' as const,
        beginAtZero: true,
        max: y1Max,
        grid: {
          drawOnChartArea: false,
        },
        ticks: {
          color: '#9079D6',
          font: { weight: 'bold' as const },
          stepSize: y1StepSize,
          callback(value: any) {
            return `${Math.round(value)}%`;
          },
        },
      },
      x: {
        grid: {
          display: false,
        },
        ticks: {
          color: '#2C2A4A',
          font: { weight: 'bold' as const },
        },
      },
    },
  };

  return (
    <section className="surface-panel min-w-0 p-4">
      <PanelTitle icon={CalendarRange} label="Operations" title="Bookings" />
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Metric label="Booked" value={bookings.totals.bookings} />
        <Metric label="Completed" value={bookings.totals.completed} />
        <Metric label="Cancelled" value={bookings.totals.cancelled} />
        <Metric label="No show" value={bookings.totals.no_show} />
      </div>
      <div className="mt-6 h-[320px] relative">
        {bookings.trend.length ? (
          <Chart type="bar" data={chartData} options={chartOptions as any} />
        ) : (
          <SmallEmpty label="No appointments were found in this period." />
        )}
      </div>
    </section>
  );
}

function TherapistUtilization({
  utilization,
  error,
  loading,
}: {
  utilization: ClinicUtilization | null;
  error?: string;
  loading: boolean;
}) {
  if (loading) return <NoticePanel label="Loading therapist utilization..." loading />;
  if (error) return <NoticePanel label={error} />;
  if (!utilization) return <NoticePanel label="Select a clinic to see therapist utilization." />;

  return (
    <section className="surface-panel min-w-0 overflow-hidden">
      <div className="p-4">
        <PanelTitle icon={UserRoundCheck} label="Operations" title="Therapists" />
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric label="Pressure" value={`${utilization.clinic.booking_pressure_rate}%`} />
          <Metric label="Completed util." value={`${utilization.clinic.completed_utilization_rate}%`} />
          <Metric label="Capacity" value={utilization.clinic.capacity_slots} />
          <Metric label="Open slots" value={utilization.clinic.available_slots} />
        </div>
      </div>
      <div className="overflow-x-auto border-t border-brand-border">
        <table className="min-w-full border-collapse text-left">
          <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Therapist</th>
              <th className="px-4 py-3">Booked</th>
              <th className="px-4 py-3">Pressure</th>
              <th className="px-4 py-3">Completed</th>
              <th className="px-4 py-3">Cancelled</th>
              <th className="px-4 py-3">Open slots</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
            {utilization.therapists.length ? utilization.therapists.map(row => (
              <TherapistRow key={row.therapist_id || 'unassigned'} row={row} />
            )) : (
              <tr><td className="px-4 py-5" colSpan={6}><SmallEmpty label="No active therapists are available for this clinic." /></td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TherapistRow({ row }: { row: ClinicTherapistUtilization }) {
  return (
    <tr>
      <td className="px-4 py-3 font-black">{row.therapist_name}</td>
      <td className="px-4 py-3">{row.bookings}</td>
      <td className="px-4 py-3"><PressureBadge value={row.booking_pressure_rate} /></td>
      <td className="px-4 py-3">{row.completed}</td>
      <td className="px-4 py-3">{row.cancelled}</td>
      <td className="px-4 py-3">{row.available_slots}</td>
    </tr>
  );
}

// Keep other local helpers unchanged
function PanelTitle({ icon: Icon, label, title }: { icon: typeof Activity; label: string; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-pool/25 text-brand-primary">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-black uppercase text-brand-primary">{label}</p>
        <h2 className="truncate text-lg font-black text-brand-blackberry">{title}</h2>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <article className="rounded-lg border border-brand-border bg-brand-surface p-2">
      <p className="text-xs font-black uppercase text-slate-500">{label}</p>
      <p className="mt-1 break-words text-lg font-black text-brand-blackberry">{value}</p>
    </article>
  );
}

function PressureBadge({ value }: { value: number }) {
  const style = value >= 85
    ? 'bg-amber-100 text-clinic-amber'
    : value >= 65
      ? 'bg-brand-pool/25 text-brand-primary'
      : 'bg-emerald-50 text-clinic-green';

  return <span className={`status-pill ${style}`}>{value}%</span>;
}

function NoticePanel({ label, loading = false }: { label: string; loading?: boolean }) {
  return <div className={`surface-panel p-4 text-sm font-bold text-slate-600 ${loading ? 'min-h-28 animate-pulse' : ''}`}>{label}</div>;
}

function SmallEmpty({ label }: { label: string }) {
  return <p className="text-sm font-bold text-slate-500">{label}</p>;
}

function addDays(date: Date, days: number) {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value;
}

function localIso(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function countRangeDays(range: { from: string; to: string }) {
  const start = parseSafeDate(range.from);
  const end = parseSafeDate(range.to);
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
}
