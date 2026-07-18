'use client';

import { CalendarClock, FileCog, Mail, Play, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import { apiRequest, normalizeError, useResource } from './dashboard-api';

type AutomationFileConfig = {
  id?: string;
  display_name: string;
  enabled: boolean;
  erp_export_label: string;
  file_key: 'patients' | 'appointments' | 'invoices' | 'invoice_items';
  import_type: 'patients' | 'appointments' | 'invoices' | 'invoice_items';
  min_row_count: number;
  required: boolean;
  run_order: number;
};

type AutomationRecipient = {
  active: boolean;
  email: string;
  id?: string;
};

type AutomationSettings = {
  daily_run_time: string;
  email_subject_prefix: string;
  enabled: boolean;
  erp_export_url: string | null;
  erp_login_url: string | null;
  erp_username: string | null;
  files: AutomationFileConfig[];
  has_erp_password: boolean;
  id: string;
  recipients: AutomationRecipient[];
  send_failure_email: boolean;
  send_success_email: boolean;
  timezone: string;
};

type AutomationRunFile = {
  file_key: string;
  row_count: number;
  status: string;
};

type AutomationRun = {
  automation_run_files?: AutomationRunFile[];
  created_at: string;
  error_summary?: unknown;
  id: string;
  run_date: string;
  status: string;
  triggered_by: string;
};

const DEFAULT_FILES: AutomationFileConfig[] = [
  { file_key: 'patients', display_name: 'Patients', erp_export_label: 'Patients', import_type: 'patients', run_order: 1, required: true, enabled: true, min_row_count: 1 },
  { file_key: 'appointments', display_name: 'Appointments', erp_export_label: 'Appointments', import_type: 'appointments', run_order: 2, required: true, enabled: true, min_row_count: 1 },
  { file_key: 'invoices', display_name: 'Invoices', erp_export_label: 'Invoices', import_type: 'invoices', run_order: 3, required: true, enabled: true, min_row_count: 1 },
  { file_key: 'invoice_items', display_name: 'Invoice Items', erp_export_label: 'Invoice Items', import_type: 'invoice_items', run_order: 4, required: true, enabled: true, min_row_count: 1 },
];

export default function AutomationSettingsPanel() {
  const settingsResource = useResource<AutomationSettings>('/api/automation/settings');
  const [form, setForm] = useState<AutomationSettings | null>(null);
  const [password, setPassword] = useState('');
  const [recipientDraft, setRecipientDraft] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [historyDate, setHistoryDate] = useState('');
  const runsQuery = historyDate ? `/api/automation/runs?limit=20&run_date=${historyDate}` : '/api/automation/runs?limit=8';
  const runsResource = useResource<AutomationRun[]>(runsQuery);

  useEffect(() => {
    if (settingsResource.data) {
      setForm({
        ...settingsResource.data,
        daily_run_time: String(settingsResource.data.daily_run_time || '22:00').slice(0, 5),
        files: settingsResource.data.files?.length ? settingsResource.data.files : DEFAULT_FILES,
        recipients: settingsResource.data.recipients || [],
      });
    }
  }, [settingsResource.data]);

  const sortedFiles = useMemo(() => [...(form?.files || [])].sort((a, b) => a.run_order - b.run_order), [form?.files]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    setBusy(true);
    setMessage(null);

    try {
      const result = await apiRequest<AutomationSettings>('/api/automation/settings', {
        body: JSON.stringify({
          ...form,
          erp_password: password || undefined,
          files: sortedFiles,
          recipients: form.recipients,
        }),
        method: 'POST',
      });
      setForm({
        ...result.data,
        daily_run_time: String(result.data.daily_run_time || '22:00').slice(0, 5),
      });
      setPassword('');
      settingsResource.reload();
      runsResource.reload();
      setMessage('Automation settings saved.');
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  if (settingsResource.loading && !form) {
    return <Notice label="Loading automation settings..." loading />;
  }

  if (settingsResource.error && !form) {
    return (
      <section className="surface-panel p-4">
        <PanelTitle icon={CalendarClock} label="Automatic ERP Import" title="Configuration" />
        <p className="mt-3 text-sm font-bold text-slate-600">{settingsResource.error.message}</p>
      </section>
    );
  }

  if (!form) return null;

  return (
    <section className="surface-panel overflow-hidden">
      <form onSubmit={save}>
        <div className="grid gap-4 p-4 xl:grid-cols-[1fr_auto] xl:items-center">
          <PanelTitle icon={CalendarClock} label="Automatic ERP Import" title="Configuration" />
          <button className="toolbar-button-primary justify-self-start xl:justify-self-end" disabled={busy} type="submit">
            <Save className="h-4 w-4" />
            {busy ? 'Saving...' : 'Save settings'}
          </button>
          {message ? <p className="text-sm font-bold text-brand-blackberry xl:col-span-2">{message}</p> : null}
        </div>

        <div className="grid gap-4 border-t border-brand-border p-4 2xl:grid-cols-2">
          <section className="grid gap-3">
            <PanelSubtitle icon={Play} title="Schedule" />
            <label className="inline-flex items-center gap-2 text-sm font-black text-brand-blackberry">
              <input checked={form.enabled} onChange={event => setForm({ ...form, enabled: event.target.checked })} type="checkbox" />
              Automation enabled
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Daily run time">
                <input className="field" onChange={event => setForm({ ...form, daily_run_time: event.target.value })} type="time" value={form.daily_run_time} />
              </Field>
              <Field label="Timezone">
                <input className="field" onChange={event => setForm({ ...form, timezone: event.target.value })} value={form.timezone} />
              </Field>
            </div>
          </section>

          <section className="grid gap-3">
            <PanelSubtitle icon={ShieldCheck} title="ERP access" />
            <Field label="ERP login URL">
              <input className="field" onChange={event => setForm({ ...form, erp_login_url: event.target.value })} placeholder="https://app.example.com/login" value={form.erp_login_url || ''} />
            </Field>
            <Field label="ERP export URL">
              <input className="field" onChange={event => setForm({ ...form, erp_export_url: event.target.value })} placeholder="https://app.example.com/exports" value={form.erp_export_url || ''} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="ERP username">
                <input className="field" onChange={event => setForm({ ...form, erp_username: event.target.value })} value={form.erp_username || ''} />
              </Field>
              <Field label={form.has_erp_password ? 'ERP password (saved)' : 'ERP password'}>
                <input className="field" onChange={event => setPassword(event.target.value)} placeholder={form.has_erp_password ? 'Leave blank to keep saved password' : ''} type="password" value={password} />
              </Field>
            </div>
          </section>
        </div>

        <section className="border-t border-brand-border p-4">
          <PanelSubtitle icon={FileCog} title="Required files" />
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">File</th>
                  <th className="px-3 py-2">ERP label</th>
                  <th className="px-3 py-2">Import type</th>
                  <th className="px-3 py-2">Min rows</th>
                  <th className="px-3 py-2">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {sortedFiles.map(file => (
                  <tr key={file.file_key}>
                    <td className="px-3 py-2 font-black text-brand-blackberry">{file.display_name}</td>
                    <td className="px-3 py-2">
                      <input className="field min-w-48" onChange={event => updateFile(file.file_key, { erp_export_label: event.target.value })} value={file.erp_export_label} />
                    </td>
                    <td className="px-3 py-2 font-bold text-slate-600">{titleCase(file.import_type)}</td>
                    <td className="px-3 py-2">
                      <input className="field w-24" min={0} onChange={event => updateFile(file.file_key, { min_row_count: Number(event.target.value) })} type="number" value={file.min_row_count} />
                    </td>
                    <td className="px-3 py-2">
                      <input checked={file.enabled} onChange={event => updateFile(file.file_key, { enabled: event.target.checked })} type="checkbox" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-4 border-t border-brand-border p-4 2xl:grid-cols-[0.9fr_1.1fr]">
          <div className="grid gap-3">
            <PanelSubtitle icon={Mail} title="Email recipients" />
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <input className="field" onChange={event => setRecipientDraft(event.target.value)} placeholder="manager@example.com" type="email" value={recipientDraft} />
              <button className="toolbar-button" onClick={addRecipient} type="button">
                <Mail className="h-4 w-4" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {form.recipients.length ? form.recipients.map(recipient => (
                <button className="status-pill bg-brand-lavender/30 text-brand-primary" key={recipient.email} onClick={() => removeRecipient(recipient.email)} type="button">
                  {recipient.email}
                </button>
              )) : <p className="text-sm font-bold text-slate-500">No recipients configured.</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="inline-flex items-center gap-2 text-sm font-black text-brand-blackberry">
                <input checked={form.send_success_email} onChange={event => setForm({ ...form, send_success_email: event.target.checked })} type="checkbox" />
                Success emails
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-black text-brand-blackberry">
                <input checked={form.send_failure_email} onChange={event => setForm({ ...form, send_failure_email: event.target.checked })} type="checkbox" />
                Failure emails
              </label>
            </div>
            <Field label="Subject prefix">
              <input className="field" onChange={event => setForm({ ...form, email_subject_prefix: event.target.value })} value={form.email_subject_prefix} />
            </Field>
          </div>

          <div className="grid gap-3">
            <PanelSubtitle icon={RefreshCw} title="Recent automation runs" />
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <Field label="Review day">
                <input className="field" onChange={event => setHistoryDate(event.target.value)} type="date" value={historyDate} />
              </Field>
              <button className="toolbar-button self-end" onClick={() => setHistoryDate('')} type="button">
                <RefreshCw className="h-4 w-4" />
                Recent
              </button>
            </div>
            {runsResource.loading ? <Notice label="Loading runs..." loading /> : null}
            {runsResource.error ? <Notice label={runsResource.error.message} /> : null}
            <div className="grid gap-2">
              {(runsResource.data || []).map(run => (
                <div className="rounded-lg border border-brand-border bg-brand-surface p-3" key={run.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm font-black text-brand-blackberry">{run.run_date}</strong>
                    <span className={`status-pill ${statusStyle(run.status)}`}>{titleCase(run.status)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold text-slate-500">
                    <span>{run.triggered_by}</span>
                    <span>{formatDateTime(run.created_at)}</span>
                    {(run.automation_run_files || []).map(file => (
                      <span key={file.file_key}>{file.file_key}: {file.status}</span>
                    ))}
                  </div>
                  {runNeedsAction(run) ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {hasNoDataReview(run) ? (
                        <button
                          className="toolbar-button-primary"
                          disabled={actionBusyId === run.id}
                          onClick={() => approveNoData(run.id)}
                          type="button"
                        >
                          <Save className="h-4 w-4" />
                          {actionBusyId === run.id ? 'Approving...' : 'Approve no data'}
                        </button>
                      ) : null}
                      {run.status === 'blocked' ? (
                        <button
                          className="toolbar-button"
                          disabled={actionBusyId === run.id}
                          onClick={() => retryRun(run.id)}
                          type="button"
                        >
                          <RefreshCw className="h-4 w-4" />
                          {actionBusyId === run.id ? 'Retrying...' : 'Retry after checking MedicalMet'}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
              {!runsResource.loading && !runsResource.error && !(runsResource.data || []).length ? (
                <p className="text-sm font-bold text-slate-500">No automation runs yet.</p>
              ) : null}
            </div>
          </div>
        </section>
      </form>
    </section>
  );

  function updateFile(fileKey: AutomationFileConfig['file_key'], patch: Partial<AutomationFileConfig>) {
    if (!form) return;
    setForm({
      ...form,
      files: form.files.map(file => file.file_key === fileKey ? { ...file, ...patch } : file),
    });
  }

  function addRecipient() {
    if (!form) return;
    const email = recipientDraft.trim();
    if (!email || form.recipients.some(recipient => recipient.email.toLowerCase() === email.toLowerCase())) return;
    setForm({ ...form, recipients: [...form.recipients, { email, active: true }] });
    setRecipientDraft('');
  }

  function removeRecipient(email: string) {
    if (!form) return;
    setForm({ ...form, recipients: form.recipients.filter(recipient => recipient.email !== email) });
  }

  async function approveNoData(runId: string) {
    setActionBusyId(runId);
    setMessage(null);
    try {
      await apiRequest(`/api/automation/runs/${runId}/approve-no-data`, { method: 'POST' });
      setMessage('No-data file approved and processing resumed.');
      runsResource.reload();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setActionBusyId(null);
    }
  }

  async function retryRun(runId: string) {
    setActionBusyId(runId);
    setMessage(null);
    try {
      await apiRequest(`/api/automation/runs/${runId}/retry`, { method: 'POST' });
      setMessage('Automation run processing retried.');
      runsResource.reload();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setActionBusyId(null);
    }
  }
}

function Field({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="field-label">
      {label}
      {children}
    </label>
  );
}

function PanelTitle({ icon: Icon, label, title }: { icon: typeof CalendarClock; label: string; title: string }) {
  return (
    <div className="flex items-center gap-3">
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

function PanelSubtitle({ icon: Icon, title }: { icon: typeof CalendarClock; title: string }) {
  return (
    <div className="flex items-center gap-2 text-brand-blackberry">
      <Icon className="h-4 w-4 text-brand-primary" />
      <h3 className="text-sm font-black uppercase">{title}</h3>
    </div>
  );
}

function Notice({ label, loading = false }: { label: string; loading?: boolean }) {
  return <div className={`rounded-lg bg-brand-surface p-3 text-sm font-bold text-slate-600 ${loading ? 'animate-pulse' : ''}`}>{label}</div>;
}

function titleCase(value: string) {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

function statusStyle(value: string) {
  if (value === 'completed') return 'bg-emerald-50 text-clinic-green';
  if (value === 'failed' || value === 'blocked') return 'bg-rose-50 text-clinic-red';
  if (value === 'no_data_review') return 'bg-amber-50 text-clinic-amber';
  return 'bg-brand-lavender/35 text-brand-primary';
}

function hasNoDataReview(run: AutomationRun) {
  return (run.automation_run_files || []).some(file => file.status === 'no_data_review');
}

function runNeedsAction(run: AutomationRun) {
  return run.status === 'blocked' || hasNoDataReview(run);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
