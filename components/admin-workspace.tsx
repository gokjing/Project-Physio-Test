'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  Check,
  KeyRound,
  Mail,
  Plus,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserRoundCog,
  X,
  Database,
} from 'lucide-react';
import {
  DASHBOARD_ACCESS_MODULES,
  DASHBOARD_PAGE_PERMISSION_KEYS,
  DashboardModuleName,
  getDashboardModulePermissionKeys,
} from '../constants/dashboard-access';
import { AuthUser, UserRole } from '../types/auth';
import { apiRequest, normalizeError, useResource } from './dashboard-api';
import { CustomSelect } from './custom-select';
import DateRangePicker, { DateRangePreset, getDateRange } from './date-range-picker';

type ModuleName = DashboardModuleName;
const MODULE_NAMES = DASHBOARD_ACCESS_MODULES.map(module => module.title) as ModuleName[];
const PAGE_PERMISSION_SET = new Set<string>(DASHBOARD_PAGE_PERMISSION_KEYS);

function modulePermissions(mod: ModuleName): string[] {
  return [...getDashboardModulePermissionKeys(mod)];
}

type AdminMode = 'users' | 'audit';

type FunctionPermission = {
  group: string;
  key: string;
  label: string;
};

type ManagedUser = {
  avatar_url?: string | null;
  created_at: string;
  email?: string | null;
  full_name: string;
  id: string;
  location_id: string;
  permissions: string[];
  role: UserRole;
};

type AuditLog = {
  action: string;
  created_at: string;
  id: string;
  location_id: string;
  new_data?: Record<string, unknown> | null;
  old_data?: Record<string, unknown> | null;
  record_id: string;
  table_name: string;
  user_id?: string | null;
  user_profiles?: { full_name?: string | null } | null;
};

export default function AdminWorkspace({ mode }: { mode: AdminMode }) {
  return mode === 'audit' ? <AuditWorkspace /> : <UsersWorkspace />;
}

function UsersWorkspace() {
  const session = useResource<{ user: AuthUser }>('/api/auth/me');
  const users = useResource<ManagedUser[]>('/api/admin/users?limit=50');
  const isSuperAdmin = session.data?.user.role === 'super_admin';
  const catalog = useResource<FunctionPermission[]>(isSuperAdmin ? '/api/admin/permissions' : null);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isAccessControlOpen, setIsAccessControlOpen] = useState(false);

  // Filter out super admin accounts from the list
  const filteredUsers = useMemo(() => {
    return (users.data || []).filter(user => user.role !== 'super_admin');
  }, [users.data]);

  const selected = useMemo(() => {
    return filteredUsers.find(user => user.id === selectedId) || null;
  }, [filteredUsers, selectedId]);

  return (
    <div className="grid gap-4">
      {showCreate ? (
        <CreateUserPanel
          isSuperAdmin={isSuperAdmin}
          onCreated={() => {
            setShowCreate(false);
            users.reload();
          }}
          onClose={() => setShowCreate(false)}
        />
      ) : null}

      <section className="min-w-0">
        <UsersPanel
          activeId={selected?.id || null}
          error={users.error?.message}
          loading={users.loading}
          onSelect={(id) => {
            setSelectedId(id);
            setIsAccessControlOpen(true);
          }}
          onCreateUser={() => setShowCreate(true)}
          users={filteredUsers}
          isSuperAdmin={isSuperAdmin}
        />
      </section>

      {isAccessControlOpen && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-blackberry/50 backdrop-blur-sm p-4" onClick={() => setIsAccessControlOpen(false)}>
          <div className="relative w-full max-w-5xl bg-white rounded-2xl border border-brand-border shadow-2xl overflow-hidden max-h-[90vh] flex flex-col animate-fadeIn" onClick={e => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-brand-border p-4 bg-slate-50/50">
              <div>
                <p className="text-xs font-black uppercase text-brand-primary">Access Control</p>
                <h3 className="text-lg font-black text-brand-blackberry">User Permissions</h3>
              </div>
              <button
                type="button"
                className="p-1.5 text-slate-400 hover:text-brand-blackberry rounded-lg hover:bg-slate-100 transition"
                onClick={() => setIsAccessControlOpen(false)}
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-4 flex-1">
              {isSuperAdmin ? (
                <PermissionPanel
                  catalog={catalog.data || []}
                  catalogError={catalog.error?.message}
                  catalogLoading={catalog.loading}
                  onSaved={users.reload}
                  onDeleted={(deletedId) => {
                    setIsAccessControlOpen(false);
                    setSelectedId(null);
                    users.reload();
                  }}
                  user={selected}
                />
              ) : (
                <Notice label="Permission editing is available to super admins only." />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateUserPanel({
  isSuperAdmin,
  onCreated,
  onClose,
}: {
  isSuperAdmin: boolean;
  onCreated: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sendInvite, setSendInvite] = useState(false);
  const [role, setRole] = useState<UserRole>('staff');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage(null);

    const permissions: string[] = [];
    for (const mod of MODULE_NAMES) {
      if (data.get(`module_${mod}`)) {
        permissions.push(...modulePermissions(mod));
      }
    }

    try {
      await apiRequest('/api/admin/users', {
        body: JSON.stringify({
          email: data.get('email'),
          email_confirm: !sendInvite,
          full_name: data.get('full_name'),
          location_id: isSuperAdmin && data.get('location_id') ? data.get('location_id') : undefined,
          password: sendInvite ? undefined : data.get('password'),
          role,
          send_invite: sendInvite,
          permissions,
        }),
        method: 'POST',
      });
      form.reset();
      setRole('staff');
      onCreated();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-blackberry/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="relative w-full max-w-2xl bg-white rounded-2xl border border-brand-border shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-fadeIn" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-brand-border pb-3">
          <div>
            <p className="text-xs font-black uppercase text-brand-primary">Admin</p>
            <h3 className="text-lg font-black text-brand-blackberry">Create New User</h3>
          </div>
          <button
            type="button"
            className="p-1.5 text-slate-400 hover:text-brand-blackberry rounded-lg hover:bg-slate-100 transition"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <Field label="Full name" name="full_name" required />
          <Field label="Email" name="email" required type="email" />
          {sendInvite ? null : (
            <Field
              defaultValue="Prime2026!"
              label="Password (Preset)"
              minLength={8}
              name="password"
              required
              type="text"
            />
          )}
          <div className="flex flex-col w-full">
            <CustomSelect
              label="Role"
              value={role}
              onChange={val => setRole(val as UserRole)}
              options={[
                { label: 'Staff', value: 'staff' },
                { label: 'Manager', value: 'manager' },
                { label: 'Admin', value: 'admin' },
              ]}
            />
          </div>
          <label className="md:col-span-2 flex items-center gap-2 rounded-lg border border-brand-border bg-slate-50/50 p-3 text-sm font-bold text-brand-blackberry">
            <input
              checked={sendInvite}
              name="send_invite"
              onChange={event => setSendInvite(event.target.checked)}
              type="checkbox"
            />
            <Mail className="h-4 w-4 text-brand-primary" />
            <span>Send email invite</span>
          </label>

          {/* Module Access Control */}
          <div className="md:col-span-2 border-t border-brand-border pt-4 mt-2">
            <h3 className="text-sm font-black text-brand-blackberry mb-2">Module Access Control</h3>
            <p className="text-xs font-semibold text-slate-500 mb-3">Select the key modules this user will have access to.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {MODULE_NAMES.map(mod => (
                <label className="flex items-center gap-2 rounded-lg border border-brand-border bg-slate-50/50 p-2 text-sm font-bold text-brand-blackberry cursor-pointer hover:bg-slate-50 transition" key={mod}>
                  <input
                    type="checkbox"
                    name={`module_${mod}`}
                    defaultChecked={mod === 'Account'}
                  />
                  <span>{mod}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 mt-4 border-t border-brand-border pt-4 md:col-span-2">
            <button className="toolbar-button min-h-[42px] px-6 text-sm font-black" onClick={onClose} type="button">
              Cancel
            </button>
            <button className="toolbar-button-primary min-h-[42px] px-6 text-sm font-black flex items-center gap-1.5" disabled={busy} type="submit">
              <Plus className="h-4 w-4" />
              {busy ? 'Creating...' : sendInvite ? 'Send invite' : 'Create user'}
            </button>
          </div>
          {message ? <p className="text-sm font-bold text-clinic-red md:col-span-2">{message}</p> : null}
        </form>
      </div>
    </div>
  );
}

function UsersPanel({
  activeId,
  error,
  loading,
  onSelect,
  onCreateUser,
  users,
  isSuperAdmin,
}: {
  activeId: string | null;
  error?: string;
  loading: boolean;
  onSelect: (id: string) => void;
  onCreateUser: () => void;
  users: ManagedUser[];
  isSuperAdmin: boolean;
}) {
  // Helper to list accessible modules based on permissions
  const getUserModules = (permissions: string[]): string => {
    const active: string[] = [];
    for (const mod of MODULE_NAMES) {
      const perms = modulePermissions(mod);
      const hasAny = perms.some(p => permissions.includes(p));
      if (hasAny) {
        active.push(mod);
      }
    }
    return active.length > 0 ? active.join(', ') : 'None';
  };

  return (
    <section className="surface-panel min-w-0 overflow-hidden">
      <div className="flex items-center justify-between border-b border-brand-border pr-4">
        <PanelHeading icon={UserRoundCog} label="Accounts" title="Managed users" />
        {isSuperAdmin && (
          <button
            className="toolbar-button-primary"
            onClick={onCreateUser}
            type="button"
          >
            <Plus className="h-4 w-4" />
            New user
          </button>
        )}
      </div>

      {loading ? <Notice label="Loading users..." loading /> : null}
      {error ? <Notice label={error} /> : null}
      {!loading && !error ? (
        <div className="overflow-x-auto">
          <table className="min-w-[700px] w-full border-collapse text-left">
            <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Module Access</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
              {users.length ? (
                users.map(user => (
                  <tr
                    className={`align-middle hover:bg-brand-surface/70 cursor-pointer ${
                      activeId === user.id ? 'bg-brand-pool/10' : ''
                    }`}
                    key={user.id}
                    onClick={() => onSelect(user.id)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-brand-blackberry">{user.full_name}</span>
                        <Role value={user.role} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{user.email || 'Email unavailable'}</td>
                    <td className="px-4 py-3 text-slate-600">{getUserModules(user.permissions)}</td>
                    <td className="px-4 py-3">
                      <span className="status-pill bg-clinic-green/10 text-clinic-green">Active</span>
                    </td>
                    <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                      <button
                        className="toolbar-button border border-brand-border hover:bg-slate-50 text-xs px-2.5 py-1.5 h-8 inline-flex items-center gap-1.5 ml-auto"
                        onClick={() => onSelect(user.id)}
                        type="button"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Access Control
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="px-4 py-6 text-sm font-bold text-slate-500" colSpan={5}>
                    No managed users were returned.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function PermissionPanel({
  catalog,
  catalogError,
  catalogLoading,
  onSaved,
  onDeleted,
  user,
}: {
  catalog: FunctionPermission[];
  catalogError?: string;
  catalogLoading: boolean;
  onSaved: () => void;
  onDeleted?: (deletedId: string) => void;
  user: ManagedUser | null;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [lastUserId, setLastUserId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const grouped = useMemo(() => groupPermissions(catalog.filter(permission => !PAGE_PERMISSION_SET.has(permission.key))), [catalog]);

  useEffect(() => {
    if (user && user.id !== lastUserId) {
      setLastUserId(user.id);
      setSelected(user.permissions);
      setMessage(null);
      setShowDeleteConfirm(false);
      setDeleteError(null);
    }
  }, [lastUserId, user]);

  async function handleDelete() {
    if (!user) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await apiRequest(`/api/admin/users/${user.id}`, {
        method: 'DELETE',
      });
      setShowDeleteConfirm(false);
      if (onDeleted) {
        onDeleted(user.id);
      }
    } catch (error) {
      setDeleteError(normalizeError(error).message);
    } finally {
      setDeleteBusy(false);
    }
  }

  async function save() {
    if (!user) return;
    setBusy(true);
    setMessage(null);

    try {
      await apiRequest(`/api/admin/users/${user.id}/permissions`, {
        body: JSON.stringify({ permissions: selected }),
        method: 'PATCH',
      });
      setMessage('Permissions saved.');
      onSaved();
    } catch (error) {
      setMessage(normalizeError(error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return <Notice label="Select a user to manage permissions." />;
  }

  const isModuleActive = (modName: ModuleName) => {
    const keys = modulePermissions(modName);
    return keys.every(key => selected.includes(key));
  };

  const getModuleState = (modName: ModuleName) => {
    const keys = modulePermissions(modName);
    const selectedCount = keys.filter(key => selected.includes(key)).length;
    if (selectedCount === 0) return 'No Access';
    if (selectedCount === keys.length) return 'Full Access';
    return 'Partial Access';
  };

  const toggleModule = (modName: ModuleName) => {
    const keys = modulePermissions(modName);
    const active = isModuleActive(modName);

    setSelected(current => {
      if (active) {
        return current.filter(key => !keys.includes(key));
      } else {
        return [...new Set([...current, ...keys])];
      }
    });
  };

  return (
    <section className="surface-panel min-w-0 overflow-hidden">
      <div className="flex items-center justify-between pr-4">
        <PanelHeading icon={KeyRound} label={titleCase(user.role)} title={user.full_name} />
        <button
          className="px-3 py-1.5 text-xs font-black rounded-lg border border-red-200 text-clinic-red bg-red-50 hover:bg-red-100 transition flex items-center gap-1.5 active:scale-95"
          onClick={() => {
            setDeleteError(null);
            setShowDeleteConfirm(true);
          }}
          type="button"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Account
        </button>
      </div>

      {showDeleteConfirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-blackberry/50 backdrop-blur-sm p-4" onClick={() => setShowDeleteConfirm(false)}>
          <div className="relative w-full max-w-md bg-white rounded-2xl border border-brand-border shadow-2xl p-6 space-y-4 animate-fadeIn" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-brand-border pb-3">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-red-100 text-clinic-red">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-black uppercase text-clinic-red">Warning</p>
                <h3 className="text-lg font-black text-brand-blackberry">Delete Account</h3>
              </div>
            </div>
            <p className="text-sm font-semibold text-slate-600">
              Are you sure you want to permanently delete <strong>{user.full_name}</strong>'s account? This action cannot be undone and will remove all their access permissions and profile information.
            </p>
            {deleteError ? (
              <p className="text-sm font-bold text-clinic-red">{deleteError}</p>
            ) : null}
            <div className="flex items-center justify-end gap-3 mt-4">
              <button
                className="toolbar-button min-h-[38px] px-4 text-xs font-black"
                disabled={deleteBusy}
                onClick={() => setShowDeleteConfirm(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="px-4 py-2 text-xs font-black text-white bg-clinic-red hover:bg-clinic-red/90 rounded-lg transition min-h-[38px]"
                disabled={deleteBusy}
                onClick={handleDelete}
                type="button"
              >
                {deleteBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {catalogLoading ? <Notice label="Loading permission catalog..." loading /> : null}
      {catalogError ? <Notice label={catalogError} /> : null}
      {!catalogLoading && !catalogError ? (
        <div className="grid gap-4 border-t border-brand-border p-4">
          <div>
            <h3 className="text-sm font-black text-brand-blackberry mb-3">Module Access Control</h3>
            <div className="grid gap-3 lg:grid-cols-2">
              {DASHBOARD_ACCESS_MODULES.map(module => {
                const mod = module.title;
                const active = isModuleActive(mod);
                const state = getModuleState(mod);
                return (
                  <section
                    key={mod}
                    className={`rounded-xl border p-3 transition ${
                      active
                        ? 'bg-brand-primary/10 border-brand-primary text-brand-blackberry ring-1 ring-brand-primary'
                        : state === 'Partial Access'
                          ? 'bg-brand-pool/10 border-brand-pool text-brand-blackberry'
                          : 'bg-white border-brand-border text-slate-500'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className={`text-[10px] font-black uppercase ${active ? 'text-brand-primary' : 'text-slate-400'}`}>Module</span>
                        <h4 className="text-sm font-black text-brand-blackberry">{mod}</h4>
                        <p className="mt-1 text-[10px] font-semibold text-slate-400">{state}</p>
                      </div>
                      <button
                        className="toolbar-button min-h-8 px-2 text-[11px] font-black"
                        onClick={() => toggleModule(mod)}
                        type="button"
                      >
                        {active ? 'Remove All' : 'Grant All'}
                      </button>
                    </div>

                    <details className="group mt-3 rounded-lg border border-brand-border bg-white">
                      <summary className="flex cursor-pointer select-none items-center justify-between px-3 py-2 text-xs font-black text-brand-blackberry">
                        <span>Pages</span>
                        <span className="text-brand-primary group-open:hidden">Show</span>
                        <span className="hidden text-brand-primary group-open:inline">Hide</span>
                      </summary>
                      <div className="grid gap-2 border-t border-brand-border p-3">
                        {module.pages.map(page => {
                          const checked = selected.includes(page.permission);
                          return (
                            <label className="flex min-h-10 items-center gap-2 rounded-lg border border-brand-border bg-slate-50/20 p-2 text-sm font-bold text-brand-blackberry cursor-pointer hover:bg-slate-50 transition" key={page.permission}>
                              <input
                                checked={checked}
                                onChange={event => setSelected(current => event.target.checked
                                  ? [...new Set([...current, page.permission])]
                                  : current.filter(key => key !== page.permission))}
                                type="checkbox"
                              />
                              <span>{page.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </details>
                  </section>
                );
              })}
            </div>
          </div>

          {/* Advanced Accordion */}
          <details className="group border border-brand-border rounded-xl bg-white overflow-hidden mt-2">
            <summary className="flex items-center justify-between p-4 font-black text-brand-blackberry bg-brand-lavender/10 cursor-pointer select-none">
              <span>Advanced action permissions</span>
              <span className="text-xs text-brand-primary group-open:hidden">Show</span>
              <span className="text-xs text-brand-primary hidden group-open:inline">Hide</span>
            </summary>
            <div className="p-4 space-y-4 border-t border-brand-border bg-slate-50/30">
              {grouped.map(group => (
                <section className="rounded-lg border border-brand-border bg-white p-3" key={group.name}>
                  <h3 className="text-sm font-black text-brand-blackberry">{group.name}</h3>
                  <div className="mt-3 grid gap-2 lg:grid-cols-2">
                    {group.permissions.map(permission => {
                      const checked = selected.includes(permission.key);
                      return (
                        <label className="flex min-h-11 items-start gap-2 rounded-lg border border-brand-border bg-slate-50/20 p-2 text-sm font-bold text-brand-blackberry cursor-pointer hover:bg-slate-50 transition" key={permission.key}>
                          <input
                            checked={checked}
                            className="mt-1"
                            onChange={event => setSelected(current => event.target.checked
                              ? [...current, permission.key]
                              : current.filter(key => key !== permission.key))}
                            type="checkbox"
                          />
                          <span>{permission.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button className="toolbar-button-primary" disabled={busy} onClick={save} type="button">
              <Save className="h-4 w-4" />
              {busy ? 'Saving...' : 'Save permissions'}
            </button>
            {message ? <span className="inline-flex items-center gap-1 text-sm font-bold text-brand-blackberry"><Check className="h-4 w-4 text-clinic-green" />{message}</span> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function AuditWorkspace() {
  const todayVal = useMemo(() => {
    const todayDate = new Date();
    const yyyy = todayDate.getFullYear();
    const mm = String(todayDate.getMonth() + 1).padStart(2, '0');
    const dd = String(todayDate.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const [dateRangePreset, setDateRangePreset] = useState<DateRangePreset>('this-month');
  const [customFrom, setCustomFrom] = useState(() => {
    const todayDate = new Date();
    const yyyy = todayDate.getFullYear();
    const mm = String(todayDate.getMonth() + 1).padStart(2, '0');
    return `${yyyy}-${mm}-01`; // First day of this month
  });
  const [customTo, setCustomTo] = useState(todayVal);
  const [tableName, setTableName] = useState('');
  
  const dateRange = useMemo(() => {
    if (dateRangePreset === 'custom') {
      return { from: customFrom, to: customTo };
    }
    return getDateRange(dateRangePreset, todayVal);
  }, [dateRangePreset, customFrom, customTo, todayVal]);

  const tableNameOptions = useMemo(() => [
    { label: 'All', value: '' },
    ...['partners', 'contacts', 'crm_activities', 'crm_opportunities', 'crm_tasks', 'crm_notes'].map(table => ({
      label: titleCase(table),
      value: table,
    })),
  ], []);

  const params = new URLSearchParams({ limit: '40' });
  if (dateRange.from) params.set('from', dateRange.from);
  if (dateRange.to) params.set('to', dateRange.to);
  if (tableName) params.set('table_name', tableName);
  const logs = useResource<AuditLog[]>(`/api/audit-logs?${params.toString()}`);

  return (
    <div className="grid gap-4">
      <section className="surface-panel grid gap-3 p-4">
        <div className="flex items-center gap-2 text-xs font-black uppercase text-brand-primary">
          <ShieldCheck className="h-4 w-4" />
          Audit Review
        </div>
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr] items-end">
          <DateRangePicker
            preset={dateRangePreset}
            customFrom={customFrom}
            customTo={customTo}
            todayVal={todayVal}
            onChange={(preset, fromValue, toValue) => {
              setDateRangePreset(preset);
              setCustomFrom(fromValue);
              setCustomTo(toValue);
            }}
          />
          <CustomSelect
            label="Module table"
            value={tableName}
            onChange={setTableName}
            options={tableNameOptions}
            icon={Database}
          />
        </div>
      </section>

      <section className="surface-panel min-w-0 overflow-hidden">
        <PanelHeading icon={CalendarRange} label="Activity log" title="Recent changes" />
        {logs.loading ? <Notice label="Loading audit logs..." loading /> : null}
        {logs.error ? <Notice label={logs.error.message} /> : null}
        {!logs.loading && !logs.error ? (
          <div className="overflow-x-auto border-t border-brand-border">
            <table className="min-w-full border-collapse text-left">
              <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Record</th>
                  <th className="px-4 py-3">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
                {(logs.data || []).length ? (logs.data || []).map(log => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDateTime(log.created_at)}</td>
                    <td className="px-4 py-3">{log.user_profiles?.full_name || log.user_id || '-'}</td>
                    <td className="px-4 py-3">{titleCase(log.table_name)}</td>
                    <td className="px-4 py-3"><Status value={log.action} /></td>
                    <td className="max-w-[220px] break-words px-4 py-3">{log.record_id}</td>
                    <td className="max-w-[340px] break-words px-4 py-3">{changeSummary(log)}</td>
                  </tr>
                )) : (
                  <tr><td className="px-4 py-5" colSpan={6}>No audit rows match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function PanelHeading({
  icon: Icon,
  label,
  title,
}: {
  icon: typeof ShieldCheck;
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

function Field({
  defaultValue,
  label,
  minLength,
  name,
  required = false,
  type = 'text',
}: {
  defaultValue?: string;
  label: string;
  minLength?: number;
  name: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="field-label">
      {label}
      <input
        className="field normal-case"
        defaultValue={defaultValue}
        minLength={minLength}
        name={name}
        required={required}
        type={type}
      />
    </label>
  );
}

function Role({ value }: { value: UserRole }) {
  const style = value === 'super_admin' || value === 'admin'
    ? 'bg-brand-primary text-white'
    : value === 'manager'
      ? 'bg-brand-pool/25 text-brand-primary'
      : 'bg-brand-lavender/35 text-brand-blackberry';
  return <span className={`status-pill ${style}`}>{titleCase(value)}</span>;
}

function Status({ value }: { value: string }) {
  return <span className="status-pill bg-brand-lavender/35 text-brand-primary">{titleCase(value)}</span>;
}

function Notice({ label, loading = false }: { label: string; loading?: boolean }) {
  return <div className={`surface-panel p-4 text-sm font-bold text-slate-600 ${loading ? 'min-h-24 animate-pulse' : ''}`}>{label}</div>;
}

function groupPermissions(catalog: FunctionPermission[]) {
  const grouped = new Map<string, FunctionPermission[]>();
  for (const permission of catalog) {
    grouped.set(permission.group, [...(grouped.get(permission.group) || []), permission]);
  }
  return [...grouped.entries()].map(([name, permissions]) => ({ name, permissions }));
}

function changeSummary(log: AuditLog) {
  const next = log.new_data || {};
  const previous = log.old_data || {};
  const keys = [...new Set([...Object.keys(previous), ...Object.keys(next)])]
    .filter(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))
    .filter(key => !['created_at', 'updated_at'].includes(key))
    .slice(0, 4);

  if (!keys.length) return 'Record changed.';
  return keys.map(key => titleCase(key)).join(', ');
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
