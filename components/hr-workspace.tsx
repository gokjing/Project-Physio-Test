'use client';

import { FormEvent, useMemo, useState, useEffect, useRef } from 'react';
import React from 'react';
import {
  Archive,
  BriefcaseBusiness,
  Edit3,
  Filter,
  Mail,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  UserRound,
  Users,
  X,
  UserCheck,
  Clock,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileText,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import { apiRequest, normalizeError, useResource } from './dashboard-api';
import { CustomSelect } from './custom-select';
import { Employee, EMPLOYEE_STATUSES, EMPLOYMENT_TYPES, EmployeeStatus } from '../types/hr';
import { ClinicLocation } from '../types/clinics';

type SortKey = 'employee_code' | 'full_name' | 'position' | 'location' | 'employment_type' | 'start_date' | 'employee_status';
type SortDirection = 'asc' | 'desc';

type EmployeeFormMode = {
  employee: Employee | null;
  open: boolean;
};

const sortOptions: Array<{ label: string; value: SortKey }> = [
  { label: 'Employee code', value: 'employee_code' },
  { label: 'Full name', value: 'full_name' },
  { label: 'Position', value: 'position' },
  { label: 'Branch / Location', value: 'location' },
  { label: 'Employment type', value: 'employment_type' },
  { label: 'Start date', value: 'start_date' },
  { label: 'Status', value: 'employee_status' },
];

const statusRank: Record<EmployeeStatus, number> = {
  Probation: 1,
  Active: 2,
  Archived: 3,
};

const MAIN_CLINIC = {
  id: 'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
  name: 'Prime Motion Ipoh',
};

export default function HrWorkspace() {
  const employees = useResource<Employee[]>('/api/hr/employees');
  const locations = useResource<{ locations: ClinicLocation[] }>('/api/clinics/locations?light=true');
  const rows = employees.data || [];
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [employmentType, setEmploymentType] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('full_name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [formMode, setFormMode] = useState<EmployeeFormMode>({ employee: null, open: false });

  const summary = useMemo(() => ({
    total: rows.length,
    active: rows.filter(employee => employee.employee_status === 'Active').length,
    probation: rows.filter(employee => employee.employee_status === 'Probation').length,
    archived: rows.filter(employee => employee.employee_status === 'Archived').length,
  }), [rows]);

  const locationOptions = useMemo(() => {
    const options = new Map<string, string>([[MAIN_CLINIC.id, MAIN_CLINIC.name]]);
    (locations.data?.locations || []).forEach(location => options.set(location.id, location.name));
    return [...options.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [locations.data?.locations, rows]);

  const statusOptions = useMemo(() => [
    { label: 'All statuses', value: 'all' },
    ...EMPLOYEE_STATUSES.map(opt => ({ label: opt, value: opt })),
  ], []);

  const locationFilterOptions = useMemo(() => [
    { label: 'All locations', value: 'all' },
    ...locationOptions.map(opt => ({ label: opt.name, value: opt.id })),
  ], [locationOptions]);

  const employmentTypeOptions = useMemo(() => [
    { label: 'All types', value: 'all' },
    ...EMPLOYMENT_TYPES.map(opt => ({ label: opt, value: opt })),
  ], []);

  const locationLookup = useMemo(() => {
    const lookup = new Map<string, string>([[MAIN_CLINIC.id, MAIN_CLINIC.name]]);
    locationOptions.forEach(location => lookup.set(location.id, location.name));
    return lookup;
  }, [locationOptions]);

  const visibleEmployees = useMemo(() => {
    const needle = search.trim().toLowerCase();

    return rows
      .filter(employee => {
        const matchesSearch = !needle || [
          employee.employee_code,
          employee.full_name,
          employee.phone,
          employee.email,
          employee.position,
        ].some(value => String(value || '').toLowerCase().includes(needle));

        return matchesSearch
          && (status === 'all' || employee.employee_status === status)
          && (locationFilter === 'all' || employee.location_id === locationFilter)
          && (employmentType === 'all' || employee.employment_type === employmentType);
      })
      .sort((a, b) => {
        const comparison = compareEmployees(a, b, sortKey, locationLookup);
        return sortDirection === 'asc' ? comparison : -comparison;
      });
  }, [employmentType, locationFilter, locationLookup, rows, search, sortDirection, sortKey, status]);



  return (
    <div className="grid gap-4">
      <section className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard icon={Users} label="Total Employees" value={summary.total} />
        <SummaryCard icon={UserRound} label="Active Employees" tone="green" value={summary.active} />
        <SummaryCard icon={BriefcaseBusiness} label="On Probation" tone="amber" value={summary.probation} />
        <SummaryCard icon={Archive} label="Archived" tone="red" value={summary.archived} />
      </section>

      <section className="surface-panel grid gap-3 p-4">
        <div className="flex items-center gap-2 text-xs font-black uppercase text-brand-primary">
          <Filter className="h-4 w-4" />
          Filter
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(220px,1.3fr)_repeat(3,minmax(150px,1fr))]">
          <label className="field-label">
            Search
            <span className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="field normal-case pl-9"
                onChange={event => setSearch(event.target.value)}
                placeholder="Code, name, phone, email, position"
                value={search}
              />
            </span>
          </label>
          <CustomSelect
            label="Status"
            value={status}
            onChange={setStatus}
            options={statusOptions}
            icon={UserCheck}
          />
          <CustomSelect
            label="Branch / Location"
            value={locationFilter}
            onChange={setLocationFilter}
            options={locationFilterOptions}
            icon={MapPin}
          />
          <CustomSelect
            label="Employment Type"
            value={employmentType}
            onChange={setEmploymentType}
            options={employmentTypeOptions}
            icon={Clock}
          />
        </div>
      </section>

      <section className="surface-panel min-w-0 overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-brand-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-black text-brand-blackberry">Employee Table</h2>
            <p className="text-sm font-bold text-slate-500">{visibleEmployees.length} shown</p>
          </div>
          <button
            className="toolbar-button-primary w-full sm:w-auto"
            onClick={() => setFormMode({ employee: null, open: true })}
            type="button"
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        </div>
        {employees.loading ? <Notice label="Loading employees..." loading /> : null}
        {employees.error ? <Notice label={employees.error.message} /> : null}
        {!employees.loading && !employees.error ? (
          <EmployeeTable
            employees={visibleEmployees}
            locationLookup={locationLookup}
            onEdit={employee => setFormMode({ employee, open: true })}
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSort={(key) => {
              if (sortKey === key) {
                setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
              } else {
                setSortKey(key);
                setSortDirection('asc');
              }
            }}
          />
        ) : null}
      </section>

      {formMode.open ? (
        <EmployeeFormPanel
          employee={formMode.employee}
          employees={rows}
          locations={locationOptions}
          onClose={() => setFormMode({ employee: null, open: false })}
          onSaved={() => {
            setFormMode({ employee: null, open: false });
            employees.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function EmployeeTable({
  employees,
  locationLookup,
  onEdit,
  sortKey,
  sortDirection,
  onSort,
}: {
  employees: Employee[];
  locationLookup: Map<string, string>;
  onEdit: (employee: Employee) => void;
  sortKey: SortKey;
  sortDirection: SortDirection;
  onSort: (key: SortKey) => void;
}) {
  const renderHeader = (label: string, key: SortKey) => {
    const isSorted = sortKey === key;
    return (
      <th
        onClick={() => onSort(key)}
        className="px-4 py-3 cursor-pointer hover:bg-brand-lavender/30 hover:text-brand-primary transition duration-150 select-none group"
      >
        <div className="flex items-center gap-1.5">
          <span>{label}</span>
          {isSorted ? (
            sortDirection === 'asc' ? (
              <ArrowUp className="h-3.5 w-3.5 text-brand-primary shrink-0" />
            ) : (
              <ArrowDown className="h-3.5 w-3.5 text-brand-primary shrink-0" />
            )
          ) : (
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-300 shrink-0 opacity-0 group-hover:opacity-100 transition duration-150" />
          )}
        </div>
      </th>
    );
  };

  return (
    <div className="overflow-x-auto">
      <table className="min-w-[900px] w-full border-collapse text-left">
        <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
          <tr>
            {renderHeader('Employee Code', 'employee_code')}
            {renderHeader('Full Name', 'full_name')}
            {renderHeader('Position', 'position')}
            {renderHeader('Branch / Location', 'location')}
            {renderHeader('Employment Type', 'employment_type')}
            {renderHeader('Start Date', 'start_date')}
            {renderHeader('Status', 'employee_status')}
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
          {employees.length ? employees.map(employee => (
            <tr className="align-top hover:bg-brand-surface/70" key={employee.id}>
              <td className="whitespace-nowrap px-4 py-3 font-black">{employee.employee_code || '-'}</td>
              <td className="min-w-[190px] px-4 py-3">
                <button
                  className="text-left font-black text-brand-primary hover:underline"
                  onClick={() => onEdit(employee)}
                  type="button"
                >
                  {employee.full_name}
                </button>
                <div className="mt-1 grid gap-1 text-xs font-bold text-slate-500">
                  {employee.phone ? <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{employee.phone}</span> : null}
                  {employee.email ? <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" />{employee.email}</span> : null}
                  {employee.cv_url ? (
                    <a
                      href={employee.cv_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-1 text-brand-primary hover:underline font-bold"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate max-w-[120px]" title={employee.cv_name || 'CV'}>CV</span>
                    </a>
                  ) : null}
                </div>
              </td>
              <td className="px-4 py-3">{employee.position || '-'}</td>
              <td className="px-4 py-3">{employeeLocationName(employee, locationLookup)}</td>
              <td className="whitespace-nowrap px-4 py-3">{employee.employment_type || '-'}</td>
              <td className="whitespace-nowrap px-4 py-3">{formatDate(employee.start_date)}</td>
              <td className="whitespace-nowrap px-4 py-3"><EmployeeStatusPill status={employee.employee_status} /></td>
            </tr>
          )) : (
            <tr>
              <td className="px-4 py-6 text-sm font-bold text-slate-500" colSpan={7}>No employees match the current view.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function EmployeeFormPanel({
  employee,
  employees,
  locations,
  onClose,
  onSaved,
}: {
  employee: Employee | null;
  employees: Employee[];
  locations: Array<{ id: string; name: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const isEdit = Boolean(employee);

  const usersResource = useResource<Array<{ id: string; full_name: string; email?: string | null }>>('/api/admin/users?limit=100');
  const userList = useMemo(() => {
    const list = [...(usersResource.data || [])];
    if (employee?.user_id && !list.some(u => u.id === employee.user_id)) {
      list.push({
        id: employee.user_id,
        full_name: employee.full_name,
        email: employee.email,
      });
    }
    return list;
  }, [usersResource.data, employee]);

  const [cvFile, setCvFile] = useState<File | null>(null);

  useEffect(() => {
    setCvFile(null);
  }, [employee]);

  async function handleArchive() {
    if (!employee) return;
    const confirmed = window.confirm(`Archive ${employee.full_name}?`);
    if (!confirmed) return;

    setBusy(true);
    setMessage('');
    try {
      await apiRequest<Employee>(`/api/hr/employees/${employee.id}`, { method: 'DELETE' });
      onSaved();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = formObject(event.currentTarget);
    setBusy(true);
    setMessage('');

    try {
      const saved = await apiRequest<Employee>(isEdit ? `/api/hr/employees/${employee?.id}` : '/api/hr/employees', {
        body: JSON.stringify(payload),
        method: isEdit ? 'PATCH' : 'POST',
      });

      if (cvFile && saved && saved.data) {
        const formData = new FormData();
        formData.append('file', cvFile);
        await fetch(`/api/hr/employees/${saved.data.id}/cv`, {
          method: 'POST',
          body: formData,
        });
      }

      onSaved();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid bg-brand-blackberry/40 p-0 sm:place-items-stretch sm:p-4">
      <button aria-label="Close employee form overlay" className="absolute inset-0" onClick={onClose} type="button" />
      <aside className="relative ml-auto flex h-full w-full max-w-[760px] flex-col overflow-hidden bg-white shadow-soft sm:rounded-lg">
        <div className="flex items-center justify-between gap-3 border-b border-brand-border p-4">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase text-brand-primary">{isEdit ? 'Edit employee' : 'Add employee'}</p>
            <h2 className="truncate text-xl font-black text-brand-blackberry">{employee?.full_name || 'New employee'}</h2>
          </div>
          <button className="toolbar-button h-10 w-10 px-0" onClick={onClose} type="button" aria-label="Close employee form">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form className="min-h-0 flex-1 overflow-y-auto" key={employee?.id || 'new'} onSubmit={submit}>
          <div className="grid gap-5 p-4">
            <FormSection title="Basic Information">
              <Field defaultValue={employee?.full_name} label="Full name" name="full_name" required />
              <Field defaultValue={employee?.phone} icon={Phone} label="Phone" name="phone" />
              <Field defaultValue={employee?.email} icon={Mail} label="Email" name="email" type="email" />
              <Field defaultValue={employee?.address} icon={MapPin} label="Address" name="address" />
            </FormSection>

            <FormSection title="Job Information">
              <Field defaultValue={employee?.employee_code} label="Employee code (optional)" name="employee_code" />
              <Field defaultValue={employee?.position} label="Position" name="position" />
              <SelectField defaultValue={employee?.location_id || MAIN_CLINIC.id} label="Branch / Location" name="location_id">
                {locations.map(location => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </SelectField>
              <SelectField defaultValue={employee?.employment_type || ''} label="Employment type" name="employment_type">
                <option value="">Select type</option>
                {EMPLOYMENT_TYPES.map(option => <option key={option} value={option}>{option}</option>)}
              </SelectField>
              <Field defaultValue={employee?.start_date} label="Start date" name="start_date" type="date" />
              <Field defaultValue={employee?.end_date} label="End date" name="end_date" type="date" />
              <SelectField defaultValue={employee?.employee_status || 'Probation'} label="Status" name="employee_status">
                {EMPLOYEE_STATUSES.map(option => <option key={option} value={option}>{option}</option>)}
              </SelectField>
              <SelectField defaultValue={employee?.manager_id || ''} label="Direct manager" name="manager_id">
                <option value="">No direct manager</option>
                {employees
                  .filter(candidate => candidate.id !== employee?.id && candidate.employee_status !== 'Archived')
                  .map(candidate => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.full_name}{candidate.employee_code ? ` (${candidate.employee_code})` : ''}
                    </option>
                  ))}
              </SelectField>
            </FormSection>

            <FormSection title="Emergency Contact">
              <Field defaultValue={employee?.emergency_contact_name} label="Emergency contact name" name="emergency_contact_name" />
              <Field defaultValue={employee?.emergency_contact_phone} icon={Phone} label="Emergency contact phone" name="emergency_contact_phone" />
            </FormSection>

            <FormSection title="Leave & Account Settings">
              <SelectField defaultValue={employee?.user_id || ''} label="Linked User Account" name="user_id">
                <option value="">Not linked</option>
                {userList.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.email || 'No email'})
                  </option>
                ))}
              </SelectField>
              <Field
                defaultValue={employee ? String(employee.annual_leave_entitlement) : '14'}
                label="Annual Leave Entitlement"
                name="annual_leave_entitlement"
                type="number"
              />
            </FormSection>

            <FormSection title="Documents">
              {employee?.cv_url ? (
                <div className="md:col-span-2 p-3 bg-slate-50 border border-brand-border rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-5 w-5 text-brand-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-700 truncate max-w-[280px]" title={employee.cv_name || 'CV'}>
                        {employee.cv_name || 'CV Document'}
                      </p>
                      <a
                        href={employee.cv_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-brand-primary hover:underline font-bold"
                      >
                        View Document
                      </a>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const confirmed = window.confirm('Are you sure you want to delete this CV?');
                      if (!confirmed) return;
                      setBusy(true);
                      try {
                        await apiRequest(`/api/hr/employees/${employee.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ cv_url: null, cv_name: null }),
                        });
                        onSaved();
                      } catch (err) {
                        setMessage(normalizeError(err).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="p-1.5 hover:bg-slate-200/50 rounded-lg text-clinic-red transition duration-150"
                    title="Delete CV"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="md:col-span-2">
                  <label className="field-label">
                    Upload CV
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={e => setCvFile(e.target.files?.[0] || null)}
                      className="file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-lavender/35 file:text-brand-primary hover:file:bg-brand-lavender/50 cursor-pointer w-full text-xs font-bold text-slate-500 bg-white border border-brand-border rounded-xl shadow-sm px-3 py-2 min-h-[42px] flex items-center"
                    />
                  </label>
                </div>
              )}
            </FormSection>

            <FormSection title="Notes">
              <label className="field-label md:col-span-2">
                Notes
                <textarea className="field min-h-28 normal-case py-3" defaultValue={employee?.notes || ''} name="notes" />
              </label>
            </FormSection>

            {message ? <p className="rounded-lg border border-clinic-red/25 bg-clinic-red/10 p-3 text-sm font-bold text-clinic-red">{message}</p> : null}
          </div>

          <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-brand-border bg-white p-4 sm:flex-row sm:justify-between items-center">
            {isEdit && employee && employee.employee_status !== 'Archived' ? (
              <button
                className="toolbar-button border border-clinic-red/25 bg-clinic-red/10 text-clinic-red hover:bg-clinic-red/15 w-full sm:w-auto flex items-center justify-center gap-1.5"
                disabled={busy}
                onClick={handleArchive}
                type="button"
              >
                <Archive className="h-4 w-4" />
                Archive Employee
              </button>
            ) : (
              <div />
            )}
            <div className="flex flex-col-reverse gap-2 w-full sm:w-auto sm:flex-row">
              <button className="toolbar-button" onClick={onClose} type="button">Cancel</button>
              <button className="toolbar-button-primary" disabled={busy} type="submit">
                <Save className="h-4 w-4" />
                {busy ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Employee'}
              </button>
            </div>
          </div>
        </form>
      </aside>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  tone = 'default',
  value,
}: {
  icon: typeof Users;
  label: string;
  tone?: 'default' | 'green' | 'amber' | 'blue' | 'red';
  value: number;
}) {
  const toneClass = {
    default: 'bg-brand-pool/25 text-brand-primary',
    green: 'bg-clinic-green/10 text-clinic-green',
    amber: 'bg-clinic-amber/10 text-clinic-amber',
    blue: 'bg-brand-lavender/35 text-brand-primary',
    red: 'bg-clinic-red/10 text-clinic-red',
  }[tone];

  return (
    <article className="surface-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-black text-brand-blackberry">{value}</p>
        </div>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${toneClass}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </article>
  );
}

function FormSection({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <section className="grid gap-3">
      <h3 className="text-sm font-black text-brand-blackberry">{title}</h3>
      <div className="grid gap-3 md:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({
  defaultValue,
  icon: Icon,
  label,
  name,
  required = false,
  type = 'text',
}: {
  defaultValue?: string | null;
  icon?: typeof Phone;
  label: string;
  name: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="field-label">
      {label}
      <span className="relative">
        {Icon ? <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /> : null}
        <input
          className={`field normal-case ${Icon ? 'pl-9' : ''}`}
          defaultValue={defaultValue || ''}
          name={name}
          required={required}
          type={type}
        />
      </span>
    </label>
  );
}

function SelectField({
  children,
  defaultValue,
  label,
  name,
}: {
  children: React.ReactNode;
  defaultValue?: string | null;
  label: string;
  name: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [value, setValue] = useState(defaultValue || '');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setValue(defaultValue || '');
  }, [defaultValue]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const options = React.Children.toArray(children)
    .map(child => {
      if (React.isValidElement(child) && child.type === 'option') {
        const optionElement = child as React.ReactElement<{ value?: string; children?: React.ReactNode }>;
        return {
          value: String(optionElement.props.value ?? ''),
          label: String(optionElement.props.children ?? ''),
        };
      }
      return null;
    })
    .filter(Boolean) as Array<{ value: string; label: string }>;

  const selectedOption = options.find(opt => opt.value === value) || options[0];

  return (
    <div className="relative flex flex-col gap-1.5 w-full min-w-0" ref={containerRef}>
      <span className="text-[11px] font-black uppercase text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="field flex items-center justify-between gap-2 px-3 py-2 text-left bg-white border border-brand-border rounded-xl shadow-sm text-xs font-bold text-slate-700 hover:bg-slate-50/50 hover:border-brand-primary active:scale-[0.99] transition duration-150 min-h-[42px] normal-case"
      >
        <span className="flex items-center gap-2 truncate">
          <span className="truncate">
            {selectedOption?.label || 'Select option'}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <input type="hidden" name={name} value={value} />

      {isOpen && (
        <div className="absolute top-[calc(100%+4px)] left-0 z-50 flex flex-col gap-1 p-2 bg-white border border-brand-border rounded-2xl shadow-2xl overflow-hidden w-full min-w-[200px]">
          <div className="flex flex-col gap-0.5 max-h-[240px] overflow-y-auto">
            {options.map(option => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setValue(option.value);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs font-bold rounded-lg transition duration-150 ${
                  value === option.value
                    ? 'bg-brand-primary text-white font-black'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}


function EmployeeStatusPill({ status }: { status: EmployeeStatus }) {
  const style = status === 'Active'
    ? 'bg-clinic-green/10 text-clinic-green'
    : status === 'Probation'
      ? 'bg-clinic-amber/10 text-clinic-amber'
      : 'bg-slate-200 text-slate-600';

  return <span className={`status-pill ${style}`}>{status}</span>;
}

function Notice({ label, loading = false }: { label: string; loading?: boolean }) {
  return <div className={`p-4 text-sm font-bold text-slate-600 ${loading ? 'min-h-24 animate-pulse' : ''}`}>{label}</div>;
}

function compareEmployees(a: Employee, b: Employee, key: SortKey, locationLookup: Map<string, string>) {
  if (key === 'employee_status') {
    return statusRank[a.employee_status] - statusRank[b.employee_status];
  }

  if (key === 'start_date') {
    return dateValue(a.start_date) - dateValue(b.start_date);
  }

  if (key === 'location') {
    return employeeLocationName(a, locationLookup).localeCompare(employeeLocationName(b, locationLookup), undefined, { sensitivity: 'base' });
  }

  return String(a[key] || '').localeCompare(String(b[key] || ''), undefined, { sensitivity: 'base' });
}

function employeeLocationName(employee: Employee, locationLookup: Map<string, string>) {
  return locationLookup.get(employee.location_id) || MAIN_CLINIC.name;
}

function dateValue(value: string | null) {
  return value ? new Date(value).getTime() : 0;
}

function formatDate(value: string | null) {
  if (!value) return '-';
  const parts = value.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return value;
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date);
}

function formObject(form: HTMLFormElement) {
  const data = new FormData(form);
  return Object.fromEntries(data.entries());
}

function uniqueOptions(values: Array<string | null>) {
  return [...new Set(values.map(value => (value || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
