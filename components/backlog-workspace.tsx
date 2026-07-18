'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  CalendarClock,
  ClipboardList,
  FileText,
  PackageCheck,
  Search,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { OperationsPackageBacklog, OperationsPackageBacklogRow } from '../types/clinics';
import { CustomSelect } from './custom-select';
import { useResource } from './dashboard-api';

export default function BacklogWorkspace() {
  const [locationId, setLocationId] = useState('all');
  const [serviceCategory, setServiceCategory] = useState('');
  const [practitioner, setPractitioner] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const path = useMemo(() => {
    const params = new URLSearchParams({ available_only: 'true', location_id: locationId });
    if (serviceCategory) params.set('service_category', serviceCategory);
    if (practitioner) params.set('practitioner', practitioner);
    const search = searchQuery.trim();
    if (search) params.set('q', search);
    return `/api/operations/backlog?${params.toString()}`;
  }, [locationId, practitioner, searchQuery, serviceCategory]);

  const backlog = useResource<OperationsPackageBacklog>(path);
  const rows = backlog.data?.rows || [];
  const summary = backlog.data?.summary || {
    clients: 0,
    package_invoices: 0,
    sessions_available: 0,
    sessions_used: 0,
  };

  const locationOptions = useMemo(() => [
    { label: 'All locations', value: 'all' },
    ...(backlog.data?.filter_options.locations || []),
  ], [backlog.data?.filter_options.locations]);

  const serviceOptions = useMemo(() => [
    { label: 'All service categories', value: '' },
    ...(backlog.data?.filter_options.service_categories || []),
  ], [backlog.data?.filter_options.service_categories]);

  const practitionerOptions = useMemo(() => [
    { label: 'All practitioners', value: '' },
    ...(backlog.data?.filter_options.practitioners || []),
  ], [backlog.data?.filter_options.practitioners]);

  return (
    <div className="grid gap-4">
      <section className="surface-panel p-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <PanelTitle
            icon={Activity}
            label="Operations"
            title="Package Backlog"
            subtitle="Current package balances from the Package Usages import."
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:min-w-[620px]">
            <Metric icon={Users} label="Clients" value={summary.clients} />
            <Metric icon={FileText} label="Invoices" value={summary.package_invoices} />
            <Metric icon={PackageCheck} label="Available" value={formatSessions(summary.sessions_available)} />
            <Metric icon={ClipboardList} label="Used" value={formatSessions(summary.sessions_used)} />
          </div>
        </div>
      </section>

      <section className="surface-panel p-4">
        <div className="mb-3 text-xs font-black uppercase text-brand-primary">Filter</div>
        <div className="grid gap-3 lg:grid-cols-[1fr_1fr_1fr_minmax(260px,1.1fr)]">
          <CustomSelect
            icon={Building2}
            label="Location"
            onChange={setLocationId}
            options={locationOptions}
            value={locationId}
          />
          <CustomSelect
            icon={ClipboardList}
            label="Service category"
            onChange={setServiceCategory}
            options={serviceOptions}
            value={serviceCategory}
          />
          <CustomSelect
            icon={UserCheck}
            label="Practitioner"
            onChange={setPractitioner}
            options={practitionerOptions}
            value={practitioner}
          />
          <label className="field-label min-w-0">
            Search
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                className="field pl-9 normal-case"
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Patient, ID, or invoice..."
                value={searchQuery}
              />
            </span>
          </label>
        </div>
      </section>

      {backlog.loading && !backlog.data ? <NoticePanel label="Loading package usage backlog..." loading /> : null}
      {backlog.error ? <NoticePanel label={backlog.error.message} /> : null}

      {!backlog.loading && !backlog.error ? (
        <PackageBacklogTable rows={rows} refreshing={backlog.loading} />
      ) : null}
    </div>
  );
}

function PackageBacklogTable({
  refreshing,
  rows,
}: {
  refreshing: boolean;
  rows: OperationsPackageBacklogRow[];
}) {
  return (
    <section className="surface-panel min-w-0 overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-brand-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <PanelTitle icon={PackageCheck} label="Backlog" title="Available Package Sessions" />
        <span className={`status-pill bg-brand-pool/25 text-brand-primary ${refreshing ? 'animate-pulse' : ''}`}>
          {rows.length} package{rows.length === 1 ? '' : 's'}
        </span>
      </div>

      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="min-w-[1080px] w-full border-collapse text-left text-sm">
            <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Patient Name</th>
                <th className="px-4 py-3">Invoice ID</th>
                <th className="px-4 py-3">Service Category</th>
                <th className="px-4 py-3 text-right"># Sessions Available</th>
                <th className="px-4 py-3 text-right"># Sessions Used</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Practitioner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border font-semibold text-slate-700">
              {rows.map(row => (
                <tr className="transition hover:bg-brand-surface/60" key={row.package_usage_id}>
                  <td className="px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-black text-brand-blackberry">{row.patient_full_name}</p>
                      <p className="mt-1 text-[11px] font-bold uppercase text-slate-400">{row.patient_code}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-black text-brand-blackberry">{row.invoice_id_raw || row.invoice_number || 'Unassigned'}</p>
                      {row.invoice_number ? <p className="mt-1 text-[11px] font-bold text-slate-400">{row.invoice_number}</p> : null}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="max-w-[260px]">
                      <p className="font-black text-brand-blackberry">{row.service_category}</p>
                      <p className="mt-1 truncate text-[11px] font-bold text-slate-400">{row.package_name}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {row.renewal_follow_up ? (
                        <span className="status-pill bg-amber-50 text-amber-700">
                          Follow up
                        </span>
                      ) : null}
                      <span className="status-pill bg-clinic-green/10 text-clinic-green">
                        {formatSessions(row.sessions_available)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-black text-brand-blackberry">
                    {formatSessions(row.sessions_used)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-2 text-slate-600">
                      <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                      {row.location_name || row.business}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="min-w-[160px]">
                      <p className="font-bold text-slate-700">{row.practitioner || 'Unassigned'}</p>
                      {row.practitioner_position ? (
                        <p className="mt-1 text-[11px] font-black uppercase text-brand-primary">{row.practitioner_position}</p>
                      ) : null}
                      {row.appointment_date ? (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {formatDate(row.appointment_date)}
                        </p>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid min-h-[240px] place-items-center p-8 text-center">
          <div className="max-w-sm">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-brand-surface text-slate-400">
              <PackageCheck className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-base font-black text-brand-blackberry">No Available Packages</h2>
            <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-500">
              No package usage rows match the current backlog filters.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function PanelTitle({
  icon: Icon,
  label,
  subtitle,
  title,
}: {
  icon: LucideIcon;
  label: string;
  subtitle?: string;
  title: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-pool/25 text-brand-primary">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-black uppercase text-brand-primary">{label}</p>
        <h2 className="truncate text-lg font-black text-brand-blackberry">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm font-semibold leading-relaxed text-slate-500">{subtitle}</p> : null}
      </div>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
}) {
  return (
    <article className="rounded-lg border border-brand-border bg-brand-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-black uppercase text-slate-500">{label}</p>
        <Icon className="h-4 w-4 shrink-0 text-brand-primary" />
      </div>
      <p className="mt-2 break-words text-xl font-black text-brand-blackberry">{value}</p>
    </article>
  );
}

function NoticePanel({ label, loading = false }: { label: string; loading?: boolean }) {
  return (
    <section className={`surface-panel p-4 text-sm font-bold text-slate-600 ${loading ? 'animate-pulse' : ''}`}>
      {label}
    </section>
  );
}

function formatSessions(value: number) {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
