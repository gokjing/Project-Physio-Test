'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, CalendarDays, Download, UserRoundCheck, Users } from 'lucide-react';
import { CustomSelect } from './custom-select';
import { DashboardApiError, useResource } from './dashboard-api';
import {
  CommissionReportTotals,
  OmCommissionReportRow,
  PartnerCommissionReportRow,
  ReportResponse,
  TherapistAbrReportRow,
  TherapistAbrReportTotals,
} from '../types/reports';

type ReportMode = 'om-commissions' | 'partners-commissions' | 'therapists-abr';

type Column<Row> = {
  header: string;
  value: (row: Row, index: number) => string;
};

type ReportPayload<Row, Totals> = ReportResponse<Row, Totals>;

const reportConfig = {
  'om-commissions': {
    endpoint: 'om-commissions',
    fileName: 'om-commissions',
  },
  'partners-commissions': {
    endpoint: 'partners-commissions',
    fileName: 'partners-commissions',
  },
  'therapists-abr': {
    endpoint: 'therapists-abr',
    fileName: 'therapists-abr',
  },
} as const;

export default function ReportsWorkspace({ mode }: { mode: ReportMode }) {
  const today = useMemo(() => toDateInput(new Date()), []);
  const [from, setFrom] = useState(() => monthStartInput(new Date()));
  const [to, setTo] = useState(today);
  const [locationId, setLocationId] = useState('all');
  const [omId, setOmId] = useState('all');
  const [partnerId, setPartnerId] = useState('all');
  const [therapistId, setTherapistId] = useState('');
  const config = reportConfig[mode];

  const path = useMemo(() => {
    const params = new URLSearchParams({ from, to, location_id: locationId });
    if (mode === 'om-commissions' && omId !== 'all') {
      params.set('om_id', omId);
    }
    if (mode === 'partners-commissions' && partnerId !== 'all') {
      params.set('partner_id', partnerId);
    }
    if (mode === 'therapists-abr' && therapistId) {
      params.set('therapist_id', therapistId);
    }
    return `/api/reports/${config.endpoint}?${params.toString()}`;
  }, [config.endpoint, from, locationId, mode, omId, partnerId, therapistId, to]);

  if (mode === 'om-commissions') {
    return (
      <ReportPage<OmCommissionReportRow, CommissionReportTotals>
        columns={omColumns}
        empty="No OM commission rows match these filters."
        exportName={`${config.fileName}-${from}-to-${to}.csv`}
        from={from}
        locationId={locationId}
        mode={mode}
        omId={omId}
        partnerId={partnerId}
        path={path}
        setFrom={setFrom}
        setLocationId={setLocationId}
        setOmId={setOmId}
        setPartnerId={setPartnerId}
        setTherapistId={setTherapistId}
        setTo={setTo}
        therapistId={therapistId}
        to={to}
      />
    );
  }

  if (mode === 'partners-commissions') {
    return (
      <ReportPage<PartnerCommissionReportRow, CommissionReportTotals>
        columns={partnerColumns}
        empty="No partner commission rows match these filters."
        exportName={`${config.fileName}-${from}-to-${to}.csv`}
        from={from}
        locationId={locationId}
        mode={mode}
        omId={omId}
        partnerId={partnerId}
        path={path}
        setFrom={setFrom}
        setLocationId={setLocationId}
        setOmId={setOmId}
        setPartnerId={setPartnerId}
        setTherapistId={setTherapistId}
        setTo={setTo}
        therapistId={therapistId}
        to={to}
      />
    );
  }

  return (
    <ReportPage<TherapistAbrReportRow, TherapistAbrReportTotals>
      columns={therapistAbrColumns}
      empty={therapistId ? 'No ABR rows match these filters.' : 'Select a therapist to preview ABR rows.'}
      exportName={`${config.fileName}-${from}-to-${to}.csv`}
      from={from}
      locationId={locationId}
      mode={mode}
      omId={omId}
      partnerId={partnerId}
      path={path}
      setFrom={setFrom}
      setLocationId={setLocationId}
      setOmId={setOmId}
      setPartnerId={setPartnerId}
      setTherapistId={setTherapistId}
      setTo={setTo}
      therapistId={therapistId}
      to={to}
    />
  );
}

function ReportPage<Row, Totals>({
  columns,
  empty,
  exportName,
  from,
  locationId,
  mode,
  omId,
  partnerId,
  path,
  setFrom,
  setLocationId,
  setOmId,
  setPartnerId,
  setTherapistId,
  setTo,
  therapistId,
  to,
}: {
  columns: Column<Row>[];
  empty: string;
  exportName: string;
  from: string;
  locationId: string;
  mode: ReportMode;
  omId: string;
  partnerId: string;
  path: string;
  setFrom: (value: string) => void;
  setLocationId: (value: string) => void;
  setOmId: (value: string) => void;
  setPartnerId: (value: string) => void;
  setTherapistId: (value: string) => void;
  setTo: (value: string) => void;
  therapistId: string;
  to: string;
}) {
  const report = useResource<ReportPayload<Row, Totals>>(path);
  const rows = report.data?.rows || [];

  const locationOptions = useMemo(() => {
    const locations = report.data?.filter_options.locations || [];
    return [
      { label: 'All locations', value: 'all' },
      ...locations.map(location => ({ label: location.label, value: location.value })),
    ];
  }, [report.data?.filter_options.locations]);

  const partnerOptions = useMemo(() => {
    const partners = report.data?.filter_options.partners || [];
    return [
      { label: 'All partners', value: 'all' },
      ...partners.map(partner => ({ label: partner.label, value: partner.value })),
    ];
  }, [report.data?.filter_options.partners]);

  const operationsManagerOptions = useMemo(() => {
    const operationsManagers = report.data?.filter_options.operations_managers || [];
    return [
      { label: 'All Operations Managers', value: 'all' },
      ...operationsManagers.map(operationsManager => ({ label: operationsManager.label, value: operationsManager.value })),
    ];
  }, [report.data?.filter_options.operations_managers]);

  const therapistOptions = useMemo(() => {
    const therapists = report.data?.filter_options.therapists || [];
    return [
      { label: 'Select therapist', value: '' },
      ...therapists.map(therapist => ({ label: therapist.label, value: therapist.value })),
    ];
  }, [report.data?.filter_options.therapists]);

  useEffect(() => {
    if (mode !== 'therapists-abr') return;
    if (!therapistId) return;
    if (therapistOptions.some(option => option.value === therapistId)) return;
    setTherapistId('');
  }, [mode, setTherapistId, therapistId, therapistOptions]);

  useEffect(() => {
    if (mode !== 'partners-commissions') return;
    if (partnerId === 'all') return;
    if (partnerOptions.some(option => option.value === partnerId)) return;
    setPartnerId('all');
  }, [mode, partnerId, partnerOptions, setPartnerId]);

  useEffect(() => {
    if (mode !== 'om-commissions') return;
    if (omId === 'all') return;
    if (operationsManagerOptions.some(option => option.value === omId)) return;
    setOmId('all');
  }, [mode, omId, operationsManagerOptions, setOmId]);

  return (
    <div className="space-y-4">
      <section className="surface-panel p-4">
        <div className={`grid gap-3 items-end ${
          mode === 'therapists-abr'
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
        }`}>
          <label className="field-label">
            From
            <span className="relative">
              <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="field pl-10" onChange={event => setFrom(event.target.value)} type="date" value={from} />
            </span>
          </label>
          <label className="field-label">
            To
            <span className="relative">
              <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="field pl-10" onChange={event => setTo(event.target.value)} type="date" value={to} />
            </span>
          </label>
          <CustomSelect
            label="Clinic location"
            value={locationId}
            onChange={setLocationId}
            options={locationOptions}
            icon={Building2}
          />
          {mode === 'therapists-abr' ? (
            <CustomSelect
              label="Therapist"
              value={therapistId}
              onChange={setTherapistId}
              options={therapistOptions}
              icon={UserRoundCheck}
            />
          ) : mode === 'om-commissions' ? (
            <CustomSelect
              label="Operations Manager"
              value={omId}
              onChange={setOmId}
              options={operationsManagerOptions}
              icon={UserRoundCheck}
            />
          ) : (
            <CustomSelect
              label="Partner"
              value={partnerId}
              onChange={setPartnerId}
              options={partnerOptions}
              icon={Users}
            />
          )}
          <button
            className="toolbar-button min-h-[42px] justify-center"
            disabled={!rows.length}
            onClick={() => exportCsv(exportName, columns, rows)}
            type="button"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </section>

      <ReportState error={report.error} loading={report.loading}>
        <ReportTable columns={columns} empty={empty} rows={rows} />
      </ReportState>
    </div>
  );
}

function ReportTable<Row>({ columns, empty, rows }: { columns: Column<Row>[]; empty: string; rows: Row[] }) {
  return (
    <section className="surface-panel overflow-hidden">
      {rows.length === 0 ? (
        <div className="p-4">
          <p className="rounded-lg border border-dashed border-brand-border bg-brand-surface p-3 text-sm font-bold text-slate-500">{empty}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full table-fixed text-left text-sm">
            <thead className="bg-brand-surface text-xs font-black uppercase text-slate-500">
              <tr>
                {columns.map(column => (
                  <th className="px-4 py-3" key={column.header}>{column.header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr className="border-t border-brand-border hover:bg-brand-surface/70" key={rowIndex}>
                  {columns.map(column => (
                    <td className="px-4 py-3 font-semibold text-brand-blackberry" key={column.header}>
                      {column.value(row, rowIndex)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ReportState({ children, error, loading }: { children: React.ReactNode; error: DashboardApiError | null; loading: boolean }) {
  if (loading) return <div className="surface-panel min-h-[160px] animate-pulse p-4 text-sm font-bold text-slate-500">Loading report...</div>;
  if (error) return <div className="surface-panel p-4 text-sm font-bold text-slate-600">{error.message}</div>;
  return <>{children}</>;
}

const omColumns: Column<OmCommissionReportRow>[] = [
  { header: 'No.', value: (_row, index) => String(index + 1) },
  { header: 'Partners', value: row => row.partner_name },
  { header: 'Referral ID', value: row => row.referral_id || '-' },
  { header: 'Total First Visit Revenue', value: row => money(row.total_first_visit_revenue) },
  { header: 'Total First Visit Sessions', value: row => number(row.total_first_visit_sessions) },
  { header: 'Commissions', value: row => money(row.commissions) },
];

const partnerColumns: Column<PartnerCommissionReportRow>[] = [
  { header: 'No.', value: (_row, index) => String(index + 1) },
  { header: 'Client Name', value: row => row.client_name },
  { header: 'Client ID', value: row => row.client_id },
  { header: 'First Visit Revenue', value: row => money(row.first_visit_revenue) },
  { header: 'First Visit Sessions', value: row => number(row.first_visit_sessions) },
  { header: 'Commissions', value: row => money(row.commissions) },
];

const therapistAbrColumns: Column<TherapistAbrReportRow>[] = [
  { header: 'No.', value: (_row, index) => String(index + 1) },
  { header: 'Client', value: row => row.client },
  { header: 'Appointment Date', value: row => displayDate(row.appointment_date) },
  { header: 'ABR', value: row => money(row.abr) },
];

function exportCsv<Row>(fileName: string, columns: Column<Row>[], rows: Row[]) {
  const header = columns.map(column => escapeCsv(column.header)).join(',');
  const body = rows.map((row, index) => columns.map(column => escapeCsv(column.value(row, index))).join(','));
  const csv = [header, ...body].join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsv(value: string) {
  const escaped = value.replace(/"/g, '""');
  return /[",\r\n]/.test(escaped) ? `"${escaped}"` : escaped;
}

function toDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthStartInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

function money(value: number) {
  return new Intl.NumberFormat('en-MY', {
    currency: 'MYR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
    style: 'currency',
  }).format(value || 0).replace(/^MYR\s?/, 'RM ');
}

function number(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value || 0);
}

function displayDate(value: string) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}
