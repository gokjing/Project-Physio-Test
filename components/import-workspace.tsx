'use client';

import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  FileUp,
  Link2,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AuthUser } from '../types/auth';
import { apiRequest, normalizeError, useResource } from './dashboard-api';

type ImportLog = {
  created_at: string;
  detected_type: string;
  error_summary?: {
    invalid_count?: number;
    valid_count?: number;
  } | null;
  file_name: string;
  id: string;
  location_id: string;
  row_count: number;
  status: string;
  user_profiles?: { full_name?: string | null } | null;
};

type UploadResult = {
  columns: string[];
  detected_type: string;
  import_log_id: string;
  preview_rows: Record<string, unknown>[];
  row_count: number;
};

type ImportLocation = {
  id: string;
  name: string;
};

type PreviewRow = Record<string, unknown> & {
  id?: string;
  is_valid?: boolean;
  validation_errors?: Record<string, string[]> | null;
};

type ValidationSummary = {
  invalid_count: number;
  status: string;
  valid_count: number;
};

type UnresolvedMappings = {
  detected_type: string;
  import_log_id: string;
  unresolved: {
    invoices?: string[];
    partners?: string[];
    patients?: string[];
    services?: string[];
    therapists?: string[];
  };
};

type MappingOption = {
  detail: string | null;
  id: string;
  label: string;
};

type MappingType = 'therapist' | 'service' | 'partner';

const unresolvedKinds: Array<{
  key: keyof UnresolvedMappings['unresolved'];
  label: string;
  type?: MappingType;
}> = [
  { key: 'therapists', label: 'Therapists', type: 'therapist' },
  { key: 'services', label: 'Services', type: 'service' },
  { key: 'partners', label: 'Partners', type: 'partner' },
  { key: 'patients', label: 'Patients' },
  { key: 'invoices', label: 'Invoices' },
];

export default function ImportWorkspace() {
  const session = useResource<{ user: AuthUser }>('/api/auth/me');
  const logs = useResource<ImportLog[]>('/api/import/logs?limit=16');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<UploadResult | null>(null);
  const activeId = selectedId || uploaded?.import_log_id || logs.data?.[0]?.id || null;
  const preview = useResource<PreviewRow[]>(activeId ? `/api/import/preview?import_log_id=${activeId}&limit=12` : null);
  const unresolved = useResource<UnresolvedMappings>(activeId ? `/api/import/mapping/unresolved?import_log_id=${activeId}` : null);
  const activeLog = logs.data?.find(log => log.id === activeId) || null;
  const canDeleteImports = session.data?.user.role === 'super_admin'
    || session.data?.user.role === 'admin'
    || Boolean(session.data?.user.permissions?.includes('import.delete'));

  return (
    <div className="grid gap-4">
      <section className="surface-panel grid gap-4 p-4 xl:grid-cols-[1fr_auto] xl:items-end">
        <div>
          <p className="text-xs font-black uppercase text-brand-primary">Import</p>
          <h1 className="mt-1 text-2xl font-black text-brand-blackberry">Add Documents</h1>
        </div>
        <UploadPanel
          onUploaded={result => {
            setUploaded(result);
            setSelectedId(result.import_log_id);
            logs.reload();
          }}
        />
      </section>

      <section className="grid gap-4 2xl:grid-cols-[0.8fr_1.2fr]">
        <ImportHistory
          activeId={activeId}
          error={logs.error?.message}
          loading={logs.loading}
          logs={logs.data || []}
          canDelete={canDeleteImports}
          onDeleted={deletedId => {
            logs.setData(current => (current || []).filter(log => log.id !== deletedId));
            if (activeId === deletedId) {
              setSelectedId(null);
              setUploaded(current => current?.import_log_id === deletedId ? null : current);
              preview.reload();
              unresolved.reload();
            }
          }}
          onSelect={setSelectedId}
        />
        <ImportRun
          activeLog={activeLog}
          activeId={activeId}
          onChanged={() => {
            logs.reload();
            preview.reload();
            unresolved.reload();
          }}
          preview={preview}
          unresolved={unresolved}
          uploaded={uploaded?.import_log_id === activeId ? uploaded : null}
        />
      </section>
    </div>
  );
}

function UploadPanel({
  onUploaded,
}: {
  onUploaded: (result: UploadResult) => void;
}) {
  const locations = useResource<{ locations: ImportLocation[] }>('/api/clinics/locations?light=true');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage(null);

    try {
      const result = await apiRequest<UploadResult>('/api/import/upload', {
        body: new FormData(form),
        method: 'POST',
      });
      form.reset();
      onUploaded(result.data);
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-2 sm:grid-cols-[minmax(200px,0.8fr)_minmax(240px,1fr)_auto]" onSubmit={submit}>
      <label className="field-label min-w-0">
        Clinic
        <select className="field" disabled={busy || locations.loading} name="location_id" required defaultValue="">
          <option disabled value="">
            {locations.loading ? 'Loading clinics...' : 'Choose a clinic'}
          </option>
          {(locations.data?.locations || []).map(location => (
            <option key={location.id} value={location.id}>{location.name}</option>
          ))}
        </select>
      </label>
      <label className="field-label min-w-0">
        File Upload
        <input className="field normal-case file:mr-3 file:border-0 file:bg-transparent file:font-black" name="file" required type="file" />
      </label>
      <button className="toolbar-button-primary self-end" disabled={busy} type="submit">
        <FileUp className="h-4 w-4" />
        {busy ? 'Uploading...' : 'Upload'}
      </button>
      {locations.error ? <p className="text-sm font-bold text-clinic-red sm:col-span-3">{locations.error.message}</p> : null}
      {message ? <p className="text-sm font-bold text-clinic-red sm:col-span-3">{message}</p> : null}
    </form>
  );
}

function ImportHistory({
  activeId,
  canDelete,
  error,
  loading,
  logs,
  onDeleted,
  onSelect,
}: {
  activeId: string | null;
  canDelete: boolean;
  error?: string;
  loading: boolean;
  logs: ImportLog[];
  onDeleted: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function deleteRun(log: ImportLog) {
    const confirmed = window.confirm(
      `Delete ${log.file_name}? This removes the uploaded file and import history. Committed dashboard data will stay.`
    );
    if (!confirmed) return;

    setDeletingId(log.id);
    setDeleteError(null);

    try {
      await apiRequest(`/api/import/logs/${log.id}`, { method: 'DELETE' });
      onDeleted(log.id);
    } catch (error) {
      setDeleteError(normalizeError(error).message);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="surface-panel min-w-0 overflow-hidden">
      <PanelHeading icon={RefreshCw} label="Import history" title="Recent runs" />
      {loading ? <Notice label="Loading imports..." loading /> : null}
      {error ? <Notice label={error} /> : null}
      {deleteError ? <Notice label={deleteError} /> : null}
      {!loading && !error ? (
        <div className="grid divide-y divide-brand-border">
          {logs.length ? logs.map(log => (
            <div
              className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 p-4 transition hover:bg-brand-lavender/15 ${
                activeId === log.id ? 'bg-brand-pool/15' : ''
              }`}
              key={log.id}
            >
              <button className="grid min-w-0 gap-2 text-left" onClick={() => onSelect(log.id)} type="button">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="min-w-0 break-words text-sm font-black text-brand-blackberry">{log.file_name}</strong>
                  <Status value={log.status} />
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold text-slate-500">
                  <span>{titleCase(log.detected_type)}</span>
                  <span>{log.row_count} rows</span>
                  <span>{formatDateTime(log.created_at)}</span>
                </div>
              </button>
              {canDelete ? (
                <button
                  aria-label={`Delete import ${log.file_name}`}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-clinic-red disabled:opacity-50"
                  disabled={deletingId === log.id}
                  onClick={() => deleteRun(log)}
                  title="Delete upload"
                  type="button"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          )) : <Notice label="No import runs are available yet." />}
        </div>
      ) : null}
    </section>
  );
}

function ImportRun({
  activeId,
  activeLog,
  onChanged,
  preview,
  unresolved,
  uploaded,
}: {
  activeId: string | null;
  activeLog: ImportLog | null;
  onChanged: () => void;
  preview: ReturnType<typeof useResource<PreviewRow[]>>;
  unresolved: ReturnType<typeof useResource<UnresolvedMappings>>;
  uploaded: UploadResult | null;
}) {
  const [busyAction, setBusyAction] = useState<'validate' | 'commit' | null>(null);
  const [summary, setSummary] = useState<ValidationSummary | null>(null);
  const [validatedImportId, setValidatedImportId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const canCommit = activeLog?.status === 'validated' || (validatedImportId === activeId && summary?.status === 'validated');

  useEffect(() => {
    setBusyAction(null);
    setSummary(null);
    setValidatedImportId(null);
    setMessage(null);
  }, [activeId]);

  async function runAction(action: 'validate' | 'commit') {
    if (!activeId) return;
    setBusyAction(action);
    setMessage(null);

    try {
      if (action === 'validate') {
        const result = await apiRequest<ValidationSummary>('/api/import/validate', {
          body: JSON.stringify({ import_log_id: activeId }),
          method: 'POST',
        });
        setSummary(result.data);
        setValidatedImportId(activeId);
      } else {
        await apiRequest('/api/import/commit', {
          body: JSON.stringify({ import_log_id: activeId }),
          method: 'POST',
        });
        setSummary(null);
        setValidatedImportId(null);
        setMessage('Import committed.');
      }
      onChanged();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusyAction(null);
    }
  }

  if (!activeId) {
    return <Notice label="Upload a file or select an import run." />;
  }

  return (
    <section className="grid min-w-0 gap-4">
      <div className="surface-panel grid gap-4 p-4 xl:grid-cols-[1fr_auto] xl:items-center">
        <div className="min-w-0">
          <p className="text-xs font-black uppercase text-brand-primary">Selected run</p>
          <h2 className="mt-1 break-words text-xl font-black text-brand-blackberry">
            {activeLog?.file_name || uploaded?.detected_type || activeId}
          </h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {activeLog ? <Status value={activeLog.status} /> : null}
            <span className="status-pill bg-brand-lavender/30 text-brand-primary">
              {titleCase(activeLog?.detected_type || uploaded?.detected_type || 'import')}
            </span>
            <span className="status-pill bg-brand-surface text-brand-blackberry">
              {activeLog?.row_count || uploaded?.row_count || 0} rows
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="toolbar-button" disabled={Boolean(busyAction)} onClick={() => runAction('validate')} type="button">
            <ClipboardCheck className="h-4 w-4" />
            {busyAction === 'validate' ? 'Checking...' : 'Validate'}
          </button>
          <button
            className="toolbar-button-primary"
            disabled={Boolean(busyAction) || !canCommit}
            onClick={() => runAction('commit')}
            type="button"
          >
            <CheckCircle2 className="h-4 w-4" />
            {busyAction === 'commit' ? 'Committing...' : 'Commit'}
          </button>
        </div>
        {summary ? (
          <div className="grid gap-2 rounded-lg border border-brand-border bg-brand-surface p-3 text-sm font-bold sm:grid-cols-3 xl:col-span-2">
            <Metric label="Status" value={titleCase(summary.status)} />
            <Metric label="Valid" value={summary.valid_count} />
            <Metric label="Invalid" value={summary.invalid_count} />
          </div>
        ) : null}
        {message ? <p className="text-sm font-bold text-brand-blackberry xl:col-span-2">{message}</p> : null}
      </div>

      <MappingPanel activeId={activeId} data={unresolved.data} error={unresolved.error?.message} loading={unresolved.loading} onChanged={onChanged} />
      <PreviewPanel error={preview.error?.message} loading={preview.loading} rows={preview.data || uploaded?.preview_rows || []} />
    </section>
  );
}

function MappingPanel({
  activeId,
  data,
  error,
  loading,
  onChanged,
}: {
  activeId: string;
  data: UnresolvedMappings | null;
  error?: string;
  loading: boolean;
  onChanged: () => void;
}) {
  const mapGroups = unresolvedKinds.filter(kind => kind.type && data?.unresolved[kind.key]?.length);
  const sourceGroups = unresolvedKinds.filter(kind => !kind.type && data?.unresolved[kind.key]?.length);

  return (
    <section className="surface-panel min-w-0 overflow-hidden">
      <PanelHeading icon={Link2} label="Mappings" title="Resolve references" />
      {loading ? <Notice label="Checking mappings..." loading /> : null}
      {error ? <Notice label={error} /> : null}
      {!loading && !error && !mapGroups.length && !sourceGroups.length ? (
        <Notice label="No unresolved references were found for this run." />
      ) : null}
      {mapGroups.length ? (
        <div className="grid gap-3 p-4 xl:grid-cols-2">
          {mapGroups.map(group => (
            <MappingGroup
              activeId={activeId}
              erpValues={data?.unresolved[group.key] || []}
              key={group.key}
              label={group.label}
              onChanged={onChanged}
              type={group.type!}
            />
          ))}
        </div>
      ) : null}
      {sourceGroups.length ? (
        <div className="border-t border-brand-border p-4">
          <div className="flex items-start gap-3 rounded-lg bg-amber-50 p-3 text-clinic-amber">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="grid gap-2">
              {sourceGroups.map(group => (
                <p className="text-sm font-bold" key={group.key}>
                  {group.label}: {(data?.unresolved[group.key] || []).join(', ')}
                </p>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function MappingGroup({
  activeId,
  erpValues,
  label,
  onChanged,
  type,
}: {
  activeId: string;
  erpValues: string[];
  label: string;
  onChanged: () => void;
  type: MappingType;
}) {
  const optionParams = new URLSearchParams({ import_log_id: activeId, type });
  const options = useResource<MappingOption[]>(`/api/import/mapping/options?${optionParams.toString()}`);
  const [erpCode, setErpCode] = useState(erpValues[0] || '');
  const [targetId, setTargetId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);

    try {
      await apiRequest(`/api/import/mapping?import_log_id=${activeId}`, {
        body: JSON.stringify({ erp_code: erpCode, internal_id: targetId, type }),
        method: 'POST',
      });
      setMessage('Mapping saved.');
      onChanged();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rounded-lg border border-brand-border bg-brand-surface p-3" onSubmit={save}>
      <p className="text-sm font-black text-brand-blackberry">{label}</p>
      <div className="mt-3 grid gap-2">
        <label className="field-label">
          ERP reference
          <select className="field normal-case" onChange={event => setErpCode(event.target.value)} value={erpCode}>
            {erpValues.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="field-label">
          Match to
          <select className="field normal-case" onChange={event => setTargetId(event.target.value)} required value={targetId}>
            <option value="">Choose record</option>
            {(options.data || []).map(option => (
              <option key={option.id} value={option.id}>
                {option.label}{option.detail ? ` / ${option.detail}` : ''}
              </option>
            ))}
          </select>
        </label>
        <button className="toolbar-button justify-self-start" disabled={busy || options.loading} type="submit">
          <ArrowRight className="h-4 w-4" />
          {busy ? 'Saving...' : 'Save mapping'}
        </button>
        {options.error ? <p className="text-sm font-bold text-clinic-red">{options.error.message}</p> : null}
        {message ? <p className="text-sm font-bold text-brand-blackberry">{message}</p> : null}
      </div>
    </form>
  );
}

function PreviewPanel({
  error,
  loading,
  rows,
}: {
  error?: string;
  loading: boolean;
  rows: PreviewRow[];
}) {
  const columns = useMemo(() => previewColumns(rows), [rows]);

  return (
    <section className="surface-panel min-w-0 overflow-hidden">
      <PanelHeading icon={FileSearch} label="Preview" title="Staging rows" />
      {loading ? <Notice label="Loading preview..." loading /> : null}
      {error ? <Notice label={error} /> : null}
      {!loading && !error && rows.length ? (
        <div className="overflow-x-auto border-t border-brand-border">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
              <tr>
                {columns.map(column => <th className="px-4 py-3" key={column}>{titleCase(column)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border font-semibold text-brand-blackberry">
              {rows.map((row, index) => (
                <tr key={String(row.id || index)}>
                  {columns.map(column => (
                    <td className="max-w-[260px] break-words px-4 py-3 align-top" key={column}>
                      {renderCell(row[column])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {!loading && !error && !rows.length ? <Notice label="No staging rows are available for this run." /> : null}
    </section>
  );
}

function PanelHeading({
  icon: Icon,
  label,
  title,
}: {
  icon: typeof FileUp;
  label: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-pool/25 text-brand-primary">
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
    <span className="rounded-lg border border-brand-border bg-white p-2">
      <span className="block text-xs font-black uppercase text-slate-500">{label}</span>
      <span className="mt-1 block text-base font-black text-brand-blackberry">{value}</span>
    </span>
  );
}

function Notice({ label, loading = false }: { label: string; loading?: boolean }) {
  return <div className={`border-t border-brand-border p-4 text-sm font-bold text-slate-600 ${loading ? 'min-h-24 animate-pulse' : ''}`}>{label}</div>;
}

function Status({ value }: { value: string }) {
  const style = value === 'committed' || value === 'validated'
    ? 'bg-emerald-50 text-clinic-green'
    : value === 'failed'
      ? 'bg-rose-50 text-clinic-red'
      : 'bg-brand-lavender/35 text-brand-primary';
  return <span className={`status-pill ${style}`}>{titleCase(value)}</span>;
}

function previewColumns(rows: PreviewRow[]) {
  const excluded = new Set(['id', 'import_log_id', 'location_id', 'created_at']);
  const columns = rows.flatMap(row => Object.keys(row)).filter(column => !excluded.has(column));
  return [...new Set(columns)].slice(0, 7);
}

function renderCell(value: unknown) {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function titleCase(value: string) {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}
