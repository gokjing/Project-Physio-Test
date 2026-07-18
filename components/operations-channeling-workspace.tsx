'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  CheckCircle2,
  ClipboardList,
  Plus,
  RotateCw,
  UserRoundCheck,
  Users,
  X,
} from 'lucide-react';
import { CustomSelect } from './custom-select';
import { useResource } from './dashboard-api';
import type { ClinicUtilization, OperationsChannelingBacklog } from '../types/clinics';
import {
  AssignmentScenario,
  ChannelingPractitioner,
  DecisionPathStatus,
  recommendNextPractitioner,
} from '../lib/operations/channeling';

type EditablePractitioner = ChannelingPractitioner;

const PREVIEW_LOCATION_ID = 'd3b07384-d113-4956-a5d6-ec24d36ef5c3';

const DEFAULT_PRACTITIONERS: EditablePractitioner[] = [
  {
    id: 'therapist-a',
    name: 'Therapist A',
    centerAssignedBacklog: 12,
    therapistEarnedBacklog: 18,
    availableSlots: 2,
    clinicallySuitable: true,
    acceptsNewClients: true,
    rotationRank: 1,
  },
  {
    id: 'therapist-b',
    name: 'Therapist B',
    centerAssignedBacklog: 15,
    therapistEarnedBacklog: 0,
    availableSlots: 3,
    clinicallySuitable: true,
    acceptsNewClients: true,
    rotationRank: 2,
  },
  {
    id: 'therapist-c',
    name: 'Therapist C',
    centerAssignedBacklog: 14,
    therapistEarnedBacklog: 6,
    availableSlots: 1,
    clinicallySuitable: true,
    acceptsNewClients: true,
    rotationRank: 3,
  },
];

const SCENARIO_OPTIONS: Array<{ label: string; value: AssignmentScenario }> = [
  { label: 'New center-generated client', value: 'new_center_generated' },
  { label: 'Returning patient', value: 'returning_patient' },
  { label: 'Package conversion', value: 'package_conversion' },
  { label: 'Renewal / continuation', value: 'renewal_continuation' },
  { label: 'Patient preference', value: 'patient_preference' },
  { label: 'Temporary handover', value: 'temporary_handover' },
];

export default function OperationsChannelingWorkspace() {
  const today = useMemo(() => localIso(new Date()), []);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(() => localIso(addDays(new Date(), 6)));
  const [locationId, setLocationId] = useState(PREVIEW_LOCATION_ID);
  const [scenario, setScenario] = useState<AssignmentScenario>('new_center_generated');
  const [requestedPractitionerId, setRequestedPractitionerId] = useState('');
  const [currentPractitionerId, setCurrentPractitionerId] = useState('');
  const [clinicalRequiredPractitionerId, setClinicalRequiredPractitionerId] = useState('');
  const [practitioners, setPractitioners] = useState<EditablePractitioner[]>(DEFAULT_PRACTITIONERS);

  const channelingBacklogPath = useMemo(() => {
    const params = new URLSearchParams({ location_id: locationId });
    return `/api/operations/channeling/backlog?${params.toString()}`;
  }, [locationId]);
  const channelingBacklog = useResource<OperationsChannelingBacklog>(channelingBacklogPath);

  const utilizationPath = useMemo(() => {
    const params = new URLSearchParams({ from, to, location_id: locationId });
    return `/api/clinics/utilization?${params.toString()}`;
  }, [from, locationId, to]);
  const utilization = useResource<ClinicUtilization>(utilizationPath);

  useEffect(() => {
    const rows = channelingBacklog.data?.practitioners || [];
    if (!rows.length) return;

    const utilizationByName = new Map(
      (utilization.data?.therapists || []).map(row => [normalizeName(row.therapist_name), row])
    );

    setPractitioners(current => {
      const currentById = new Map(current.map(row => [row.id, row]));
      const currentByName = new Map(current.map(row => [normalizeName(row.name), row]));
      return rows
        .filter(row => row.is_assignment_candidate)
        .map((row, index) => {
          const existing = currentById.get(row.practitioner_id) || currentByName.get(normalizeName(row.practitioner_name));
          const utilizationRow = utilizationByName.get(normalizeName(row.practitioner_name));
          return {
            id: row.practitioner_id || `practitioner-${index}`,
            name: row.practitioner_position
              ? `${row.practitioner_name} · ${row.practitioner_position}`
              : row.practitioner_name,
            centerAssignedBacklog: existing?.centerAssignedBacklog ?? row.center_assigned_backlog,
            therapistEarnedBacklog: row.therapist_earned_backlog,
            availableSlots: utilizationRow?.available_slots ?? existing?.availableSlots ?? row.available_slots,
            clinicallySuitable: existing?.clinicallySuitable ?? true,
            acceptsNewClients: existing?.acceptsNewClients ?? true,
            rotationRank: existing?.rotationRank ?? index + 1,
          };
        });
    });
  }, [channelingBacklog.data?.practitioners, utilization.data?.therapists]);

  const practitionerOptions = useMemo(() => [
    { label: 'None', value: '' },
    ...practitioners.map(practitioner => ({ label: practitioner.name, value: practitioner.id })),
  ], [practitioners]);

  const locationOptions = useMemo(() => {
    const apiLocations = channelingBacklog.data?.filter_options.locations || [];
    const all = [{ label: 'Prime Motion Ipoh', value: PREVIEW_LOCATION_ID }];
    for (const location of apiLocations) {
      if (!all.some(item => item.value === location.value)) {
        all.push(location);
      }
    }
    return all;
  }, [channelingBacklog.data?.filter_options.locations]);

  const decision = useMemo(() => recommendNextPractitioner(practitioners, {
    clinicalRequiredPractitionerId: clinicalRequiredPractitionerId || undefined,
    currentPractitionerId: currentPractitionerId || undefined,
    requestedPractitionerId: requestedPractitionerId || undefined,
    scenario,
  }), [clinicalRequiredPractitionerId, currentPractitionerId, practitioners, requestedPractitionerId, scenario]);

  function updatePractitioner(id: string, patch: Partial<EditablePractitioner>) {
    setPractitioners(current => current.map(practitioner => (
      practitioner.id === id ? { ...practitioner, ...patch } : practitioner
    )));
  }

  function addPractitioner() {
    setPractitioners(current => [
      ...current,
      {
        id: `manual-${Date.now()}`,
        name: `Practitioner ${current.length + 1}`,
        centerAssignedBacklog: 0,
        therapistEarnedBacklog: 0,
        availableSlots: 1,
        clinicallySuitable: true,
        acceptsNewClients: true,
        rotationRank: current.length + 1,
      },
    ]);
  }

  function resetToSopExample() {
    setPractitioners(DEFAULT_PRACTITIONERS);
    setRequestedPractitionerId('');
    setCurrentPractitionerId('');
    setClinicalRequiredPractitionerId('');
    setScenario('new_center_generated');
  }

  return (
    <div className="grid gap-4">
      <section className="surface-panel p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="field-label">
            From
            <input className="field normal-case" onChange={event => setFrom(event.target.value)} type="date" value={from} />
          </label>
          <label className="field-label">
            To
            <input className="field normal-case" onChange={event => setTo(event.target.value)} type="date" value={to} />
          </label>
          <CustomSelect
            icon={ClipboardList}
            label="Scenario"
            onChange={value => setScenario(value as AssignmentScenario)}
            options={SCENARIO_OPTIONS}
            value={scenario}
          />
          <CustomSelect
            icon={Users}
            label="Clinic location"
            onChange={setLocationId}
            options={locationOptions}
            value={locationId}
          />
          <CustomSelect
            icon={UserRoundCheck}
            label="Clinical override"
            onChange={setClinicalRequiredPractitionerId}
            options={practitionerOptions}
            value={clinicalRequiredPractitionerId}
          />
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <CustomSelect
            icon={UserRoundCheck}
            label="Requested practitioner"
            onChange={setRequestedPractitionerId}
            options={practitionerOptions}
            value={requestedPractitionerId}
          />
          <CustomSelect
            icon={UserRoundCheck}
            label="Current / package owner"
            onChange={setCurrentPractitionerId}
            options={practitionerOptions}
            value={currentPractitionerId}
          />
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <RecommendationPanel decision={decision} />
        <DecisionTree steps={decision.decisionPath} />
      </section>

      <section className="surface-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border p-4">
          <PanelTitle icon={UserRoundCheck} label="Operations" title="Practitioner Queue" />
          <div className="flex flex-wrap gap-2">
            <button className="toolbar-button" onClick={resetToSopExample} type="button">
              <RotateCw className="h-4 w-4" />
              SOP example
            </button>
            <button className="toolbar-button-primary" onClick={addPractitioner} type="button">
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </div>

        <div className="grid gap-2 border-b border-brand-border bg-brand-surface/60 p-4 text-xs font-bold text-slate-600 sm:grid-cols-4">
          <Metric label="Synced earned backlog" value={formatSessions(channelingBacklog.data?.summary.therapist_earned_backlog || 0)} />
          <Metric label="Active clients" value={channelingBacklog.data?.summary.active_clients || 0} />
          <Metric label="Candidates" value={channelingBacklog.data?.summary.assignment_candidates || practitioners.length} />
          <Metric label="Source" value={channelingBacklog.data?.latest_import?.file_name ? 'Package Usages MV' : 'Preview'} />
        </div>

        {channelingBacklog.loading || utilization.loading ? (
          <div className="border-b border-brand-border px-4 py-3 text-xs font-black uppercase text-slate-500">
            Loading synced backlog and practitioner capacity...
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="min-w-[920px] w-full border-collapse text-left">
            <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Practitioner</th>
                <th className="px-4 py-3">Center backlog</th>
                <th className="px-4 py-3">Earned backlog</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Open slots</th>
                <th className="px-4 py-3">Suitable</th>
                <th className="px-4 py-3">Can receive</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
              {practitioners.map(practitioner => (
                <PractitionerRow
                  key={practitioner.id}
                  onChange={patch => updatePractitioner(practitioner.id, patch)}
                  onRemove={() => setPractitioners(current => current.filter(row => row.id !== practitioner.id))}
                  practitioner={practitioner}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {channelingBacklog.data?.unmatched_practitioners.length ? (
        <UnmatchedPractitioners rows={channelingBacklog.data.unmatched_practitioners} />
      ) : null}
    </div>
  );
}

function RecommendationPanel({ decision }: { decision: ReturnType<typeof recommendNextPractitioner> }) {
  const tone = decision.status === 'blocked'
    ? 'border-red-200 bg-red-50 text-red-700'
    : decision.status === 'approval_required'
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : 'border-emerald-200 bg-emerald-50 text-emerald-700';

  return (
    <section className="surface-panel p-4">
      <PanelTitle icon={CheckCircle2} label="Next Assignment" title={decision.title} />
      <div className={`mt-4 rounded-lg border p-4 ${tone}`}>
        <p className="text-xs font-black uppercase">{statusLabel(decision.status)}</p>
        <p className="mt-1 text-sm font-bold">{decision.summary}</p>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <Metric label="Fairness gap" value={decision.fairnessGap} />
        <Metric label="Fairness status" value={fairnessLabel(decision.fairnessStatus)} />
        <Metric label="Paused" value={decision.pausedPractitionerIds.length} />
      </div>
      {decision.alternates.length ? (
        <div className="mt-4 grid gap-2">
          {decision.alternates.map(alternate => (
            <div className="rounded-lg border border-brand-border bg-brand-surface p-3" key={alternate.practitioner.id}>
              <p className="text-xs font-black uppercase text-slate-500">Alternate</p>
              <p className="mt-1 text-sm font-black text-brand-blackberry">{alternate.practitioner.name}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">{alternate.reason}</p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function DecisionTree({ steps }: { steps: Array<{ label: string; outcome: string; status: DecisionPathStatus }> }) {
  return (
    <section className="surface-panel p-4">
      <PanelTitle icon={ClipboardList} label="SOP" title="Decision Tree" />
      <div className="mt-4 grid gap-2">
        {steps.map((step, index) => (
          <div key={`${step.label}-${index}`}>
            <div className="grid grid-cols-[36px_1fr] gap-3 rounded-lg border border-brand-border bg-white p-3">
              <span className={`grid h-8 w-8 place-items-center rounded-lg ${stepTone(step.status)}`}>
                {step.status === 'stop' ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              </span>
              <div>
                <p className="text-sm font-black text-brand-blackberry">{step.label}</p>
                <p className="mt-1 text-xs font-semibold text-slate-500">{step.outcome}</p>
              </div>
            </div>
            {index < steps.length - 1 ? (
              <div className="grid h-5 place-items-center text-slate-300">
                <ArrowDown className="h-4 w-4" />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function PractitionerRow({
  onChange,
  onRemove,
  practitioner,
}: {
  onChange: (patch: Partial<EditablePractitioner>) => void;
  onRemove: () => void;
  practitioner: EditablePractitioner;
}) {
  const totalBacklog = practitioner.centerAssignedBacklog + practitioner.therapistEarnedBacklog;

  return (
    <tr>
      <td className="px-4 py-3">
        <input
          className="field min-w-[180px]"
          onChange={event => onChange({ name: event.target.value })}
          value={practitioner.name}
        />
      </td>
      <td className="px-4 py-3">
        <NumberInput onChange={value => onChange({ centerAssignedBacklog: value })} value={practitioner.centerAssignedBacklog} />
      </td>
      <td className="px-4 py-3">
        <NumberInput onChange={value => onChange({ therapistEarnedBacklog: value })} value={practitioner.therapistEarnedBacklog} />
      </td>
      <td className="px-4 py-3 font-black">{totalBacklog}</td>
      <td className="px-4 py-3">
        <NumberInput onChange={value => onChange({ availableSlots: value })} value={practitioner.availableSlots} />
      </td>
      <td className="px-4 py-3">
        <Toggle checked={practitioner.clinicallySuitable} onChange={value => onChange({ clinicallySuitable: value })} />
      </td>
      <td className="px-4 py-3">
        <Toggle checked={practitioner.acceptsNewClients} onChange={value => onChange({ acceptsNewClients: value })} />
      </td>
      <td className="px-4 py-3 text-right">
        <button
          aria-label={`Remove ${practitioner.name}`}
          className="grid h-9 w-9 place-items-center rounded-lg border border-brand-border text-slate-500 transition hover:border-red-300 hover:text-red-600"
          onClick={onRemove}
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      </td>
    </tr>
  );
}

function NumberInput({ onChange, value }: { onChange: (value: number) => void; value: number }) {
  return (
    <input
      className="field w-24"
      min={0}
      onChange={event => onChange(Math.max(0, Number(event.target.value) || 0))}
      type="number"
      value={value}
    />
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      aria-pressed={checked}
      className={`status-pill min-w-[54px] justify-center ${checked ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
      onClick={() => onChange(!checked)}
      type="button"
    >
      {checked ? 'Yes' : 'No'}
    </button>
  );
}

function PanelTitle({
  icon: Icon,
  label,
  title,
}: {
  icon: typeof UserRoundCheck;
  label: string;
  title: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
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
    <article className="rounded-lg border border-brand-border bg-brand-surface p-3">
      <p className="text-xs font-black uppercase text-slate-500">{label}</p>
      <p className="mt-1 break-words text-lg font-black text-brand-blackberry">{value}</p>
    </article>
  );
}

function UnmatchedPractitioners({
  rows,
}: {
  rows: NonNullable<OperationsChannelingBacklog['unmatched_practitioners']>;
}) {
  return (
    <section className="surface-panel p-4">
      <PanelTitle icon={ClipboardList} label="Backlog Audit" title="Other Practitioner Backlog" />
      <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(row => (
          <article className="rounded-lg border border-brand-border bg-brand-surface p-3" key={row.practitioner}>
            <p className="text-sm font-black text-brand-blackberry">{row.practitioner || 'Unassigned'}</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {formatSessions(row.therapist_earned_backlog)} earned sessions across {row.active_clients} clients
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

function statusLabel(status: ReturnType<typeof recommendNextPractitioner>['status']) {
  if (status === 'approval_required') return 'Approval required';
  if (status === 'blocked') return 'Blocked';
  return 'Recommended';
}

function fairnessLabel(status: ReturnType<typeof recommendNextPractitioner>['fairnessStatus']) {
  if (status === 'high_imbalance') return 'High';
  if (status === 'mild_imbalance') return 'Mild';
  if (status === 'no_data') return 'No data';
  return 'Balanced';
}

function stepTone(status: DecisionPathStatus) {
  if (status === 'stop') return 'bg-red-50 text-red-600';
  if (status === 'review') return 'bg-amber-50 text-amber-600';
  return 'bg-emerald-50 text-emerald-600';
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

function normalizeName(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function formatSessions(value: number) {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1);
}
