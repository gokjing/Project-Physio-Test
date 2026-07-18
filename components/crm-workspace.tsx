'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Chart as ChartJS, registerables } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import {
  Building2,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Plus,
  Search,
  Trash2,
  Users,
  Copy,
  FileText,
  X,
  FileUp,
  Download,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Tag,
  UserCheck,
  CalendarDays,
  SlidersHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { apiRequest, DashboardApiError, normalizeError, useResource } from './dashboard-api';
import { CustomSelect } from './custom-select';
import { PARTNER_STAGE_DESCRIPTIONS, PARTNER_STAGES, PartnerStage, normalizePartnerStage } from '../constants/partner-stages';
import { toDateInput } from './date-range-picker';
import { MonthRangePicker } from './analytics-workspace';
import {
  ClientAcquisitionTrendPoint,
  ClientProfileDetail,
  ClientProfileDistribution,
  ClientProfileProductType,
  ClientProfileReport,
  ClientProfileRow,
  ClientProfileServiceLengthDistribution,
  ClientProfileStatus,
} from '../types/crm';

ChartJS.register(...registerables);

type CrmMode = 'clients-profile' | 'partners-hub' | 'pipeline' | 'referral-performance';

type Partner = {
  address?: string | null;
  company_name: string;
  created_at?: string | null;
  id: string;
  industry?: string | null;
  notes?: string | null;
  partner_category?: string | null;
  partner_stage?: string | null;
  partner_type?: string | null;
  preferred_name?: string | null;
  referral_id?: string | null;
  status: string;
  website?: string | null;
  last_touch_date?: string | null;
  contact_interval?: number | null;
  next_follow_up?: string | null;
  referralStats?: {
    totalRevenue: number;
    totalPatients: number;
    commissionOwed: number;
  };
};

type Contact = {
  email?: string | null;
  first_name: string;
  id: string;
  job_title?: string | null;
  last_name: string;
  partner_id: string;
  partner_name?: string | null;
  phone?: string | null;
  status: string;
};

type PipelinePartner = Pick<Partner, 'id' | 'company_name' | 'partner_category' | 'partner_stage' | 'preferred_name' | 'referral_id' | 'status'> & {
  contact_name?: string | null;
};

type PipelineBoard = {
  stages: Record<PartnerStage, { count: number; partners: PipelinePartner[] }>;
  totalCount: number;
};

type Task = {
  assigned_to_name?: string | null;
  contact_id?: string | null;
  contact_name?: string | null;
  description?: string | null;
  due_date?: string | null;
  id: string;
  partner_id?: string | null;
  partner_name?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  title: string;
};

type TaskPriority = 'low' | 'medium' | 'high' | 'critical';
type TaskStatus = 'todo' | 'in_progress' | 'done' | 'archived';

const taskStatuses: TaskStatus[] = ['todo', 'in_progress', 'done', 'archived'];
const taskPriorities: TaskPriority[] = ['low', 'medium', 'high', 'critical'];
const partnerCategoryOptions = ['Clinical', 'Non-clinical'];
const partnerStageOptions = [...PARTNER_STAGES];
const referralReadyPartnerStage = 'Agreement Signed';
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

export default function CrmWorkspace({ mode }: { mode: CrmMode }) {
  if (mode === 'clients-profile') return <ClientsProfilePage />;
  if (mode === 'partners-hub') return <PartnersPage />;
  if (mode === 'pipeline') return <PipelinePage />;
  if (mode === 'referral-performance') return <ReferralPerformancePage />;
  return <PartnersPage />;
}

function ClientsProfilePage() {
  const [locationId, setLocationId] = useState('all');
  const [status, setStatus] = useState<'all' | ClientProfileStatus>('all');
  const [ageGroup, setAgeGroup] = useState('all');
  const [productType, setProductType] = useState<ClientProfileProductType>('overall');
  const [serviceCategory, setServiceCategory] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isClientsTableOpen, setIsClientsTableOpen] = useState(false);

  const baseReportQuery = useMemo(() => {
    const params = new URLSearchParams({
      location_id: locationId,
      status,
    });
    if (ageGroup !== 'all') params.set('age_group', ageGroup);
    params.set('product_type', productType);
    if (productType === 'service' && serviceCategory) {
      params.set('service_category', serviceCategory);
    }
    return params;
  }, [ageGroup, locationId, productType, serviceCategory, status]);

  const reportPath = useMemo(() => {
    return `/api/analytics/clients-profile?${baseReportQuery.toString()}`;
  }, [baseReportQuery]);

  const profilePath = useMemo(() => {
    if (!isProfileOpen || !selectedClientId) return null;
    const params = new URLSearchParams(baseReportQuery);
    params.set('patient_id', selectedClientId);
    return `/api/analytics/clients-profile?${params.toString()}`;
  }, [baseReportQuery, isProfileOpen, selectedClientId]);

  const report = useResource<ClientProfileReport>(reportPath);
  const profileReport = useResource<ClientProfileReport>(profilePath);
  const clients = report.data?.clients || [];
  const selectedClient = profileReport.data?.selected_client
    || clients.find(client => client.patient_id === selectedClientId)
    || null;

  useEffect(() => {
    if (productType !== 'service' && serviceCategory) {
      setServiceCategory('');
    }
  }, [productType, serviceCategory]);

  useEffect(() => {
    if (selectedClientId && !clients.some(client => client.patient_id === selectedClientId)) {
      setSelectedClientId('');
      setIsProfileOpen(false);
    }
  }, [clients, selectedClientId]);

  function openClientProfile(patientId: string) {
    setSelectedClientId(patientId);
    setIsProfileOpen(true);
  }

  function downloadClientsCsv() {
    if (!clients.length) return;
    const headers = [
      'Client Name',
      'Patient Code',
      'Location',
      'PhoneNumber',
      'First Visit',
      'Latest Visit',
      'Service Days',
      'Arrived Visits',
      'Lifetime Spending',
      'Average Spend/Visit',
      'Status',
      'Top Package'
    ];
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = clients.map(c => [
      c.full_name,
      c.patient_code,
      c.location_name,
      c.phone_number || '',
      c.first_visit ? displayDate(c.first_visit) : '-',
      c.latest_visit ? displayDate(c.latest_visit) : '-',
      c.service_days,
      c.arrived_visits,
      c.lifetime_spending,
      c.average_spend_per_arrived_visit,
      c.status,
      c.top_package || ''
    ].map(val => escapeCsv(val)).join(','));

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `clients_profile_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const locationOptions = useMemo(() => {
    return [
      { label: 'All locations', value: 'all' },
      ...(report.data?.filter_options.locations || []).map(loc => ({ label: loc.name, value: loc.id })),
    ];
  }, [report.data?.filter_options.locations]);

  const statusOptions = useMemo(() => [
    { label: 'All', value: 'all' },
    { label: 'Active', value: 'active' },
    { label: 'At risk', value: 'at_risk' },
    { label: 'Inactive', value: 'inactive' },
  ], []);

  const ageGroupOptions = useMemo(() => {
    return [
      { label: 'All ages', value: 'all' },
      ...(report.data?.filter_options.age_groups || []).map(group => ({ label: group, value: group })),
    ];
  }, [report.data?.filter_options.age_groups]);

  const productTypeOptions = useMemo(() => [
    { label: 'Overall', value: 'overall' },
    { label: 'Service', value: 'service' },
    { label: 'Product', value: 'product' },
  ], []);

  const serviceCategoryOptions = useMemo(() => [
    { label: 'All service categories', value: '' },
    ...serviceCategories.map(cat => ({ label: cat, value: cat })),
  ], []);

  const statusCardConfig = useMemo(() => {
    if (!report.data) return null;
    const summary = report.data.summary;
    const activeDays = report.data.active_window_days;

    switch (status) {
      case 'active':
        return {
          icon: CheckCircle2,
          label: 'Active clients',
          value: number(summary.active_clients),
          detail: `Latest visit < ${activeDays} days`,
        };
      case 'at_risk':
        return {
          icon: AlertTriangle,
          label: 'At risk clients',
          value: number(summary.at_risk_clients),
          detail: `Latest visit ${activeDays}-30 days ago`,
        };
      case 'inactive':
        return {
          icon: Users,
          label: 'Inactive clients',
          value: number(summary.inactive_clients),
          detail: `Latest visit > 30 days ago`,
        };
      case 'all':
      default:
        return {
          icon: Users,
          label: 'All clients',
          value: number(summary.total_clients),
          detail: 'All visible clients',
        };
    }
  }, [report.data, status]);

  return (
    <div className="space-y-5">
      <section className="surface-panel p-4">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          <CustomSelect
            label="Location"
            value={locationId}
            onChange={setLocationId}
            options={locationOptions}
            icon={Building2}
          />
          <CustomSelect
            label="Status"
            value={status}
            onChange={(val: string) => setStatus(val as 'all' | ClientProfileStatus)}
            options={statusOptions}
            icon={UserCheck}
          />
          <CustomSelect
            label="Age group"
            value={ageGroup}
            onChange={setAgeGroup}
            options={ageGroupOptions}
            icon={CalendarDays}
          />
          <CustomSelect
            label="Product type"
            value={productType}
            onChange={(val: string) => setProductType(val as ClientProfileProductType)}
            options={productTypeOptions}
            icon={Tag}
          />
          <CustomSelect
            label="Service category"
            value={productType === 'service' ? serviceCategory : ''}
            onChange={(val: string) => {
              setServiceCategory(val);
              if (val) setProductType('service');
            }}
            options={serviceCategoryOptions}
            icon={ClipboardList}
          />
        </div>
      </section>

      <ResourceState error={report.error} loading={report.loading}>
        {report.data ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {statusCardConfig && (
                <ClientProfileKpiCard
                  icon={statusCardConfig.icon}
                  label={statusCardConfig.label}
                  value={statusCardConfig.value}
                  detail={statusCardConfig.detail}
                />
              )}
              <ClientProfileKpiCard icon={CircleDollarSign} label="Lifetime spending" value={money(report.data.summary.lifetime_spending)} detail="All invoice history" />
              <ClientProfileKpiCard icon={CircleDollarSign} label="Avg lifetime spend" value={money(report.data.summary.average_lifetime_spend_per_client)} detail="Per client" />
              <ClientProfileKpiCard
                icon={ClipboardList}
                label="Avg service length"
                value={report.data.summary.average_service_days ? formatServiceLength(report.data.summary.average_service_days, 2) : 'No arrived visits'}
                detail="First to latest arrived visit"
              />
            </section>

            <ClientAcquisitionLineChart rows={report.data.new_customers_by_month} />

            <section className="grid gap-4 lg:grid-cols-3">
              <ClientProfilePieChart rows={report.data.spending_by_age_group} title="Spending mix by age group" />
              <ClientProfilePieChart rows={report.data.spending_by_product_type} title="Spending mix by product type" />
              <ClientProfilePieChart rows={report.data.spending_by_service_category} title="Spending mix by service category" />
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <ClientRankedList
                clients={report.data.top_spending_clients}
                empty="No spending has been recorded for these clients."
                onSelect={openClientProfile}
                selectedClientId={selectedClientId}
                title="Top lifetime spending clients"
              />
              <ClientRankedList
                clients={report.data.high_value_at_risk_clients}
                empty="No high-value at-risk clients match these filters."
                onSelect={openClientProfile}
                selectedClientId={selectedClientId}
                title="High-value at-risk clients"
              />
            </section>

            <section className="grid gap-4">
              <section className="surface-panel overflow-hidden">
                <div className="flex w-full flex-col gap-3 border-b border-brand-border p-4 sm:flex-row sm:items-center sm:justify-between bg-white">
                  <div>
                    <p className="text-xs font-black uppercase text-brand-primary">Clients List</p>
                    <h3 className="mt-1 text-lg font-black text-brand-blackberry">Clients key information</h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      className="toolbar-button flex items-center gap-1.5 px-3 py-1.5 text-xs font-black uppercase border border-brand-border text-brand-blackberry hover:bg-brand-surface/70 transition"
                      disabled={!clients.length}
                      onClick={() => downloadClientsCsv()}
                      type="button"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                    <button
                      className="toolbar-button flex items-center gap-1.5 px-3 py-1.5 text-xs font-black uppercase border border-brand-border text-brand-blackberry hover:bg-brand-surface/70 transition"
                      onClick={() => setIsClientsTableOpen(current => !current)}
                      type="button"
                    >
                      {isClientsTableOpen ? 'Hide' : 'Show'} table ({clients.length})
                    </button>
                  </div>
                </div>
                {isClientsTableOpen ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1180px] table-fixed text-left text-xs">
                      <colgroup>
                        <col className="w-[16%]" />
                        <col className="w-[12%]" />
                        <col className="w-[10%]" />
                        <col className="w-[12%]" />
                        <col className="w-[11%]" />
                        <col className="w-[8%]" />
                        <col className="w-[11%]" />
                        <col className="w-[10%]" />
                        <col className="w-[10%]" />
                      </colgroup>
                      <thead className="bg-brand-surface text-xs font-black uppercase text-slate-500">
                        <tr>
                          <th className="px-2 py-2">Client</th>
                          <th className="px-2 py-2">PhoneNumber</th>
                          <th className="px-2 py-2">First</th>
                          <th className="px-2 py-2">Latest</th>
                          <th className="px-2 py-2">Length</th>
                          <th className="px-2 py-2">Visits</th>
                          <th className="px-2 py-2">Spend</th>
                          <th className="px-2 py-2">Avg</th>
                          <th className="px-2 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clients.length ? clients.map(client => (
                          <tr
                            className={`border-t border-brand-border transition hover:bg-brand-surface/70 ${
                              selectedClientId === client.patient_id ? 'bg-brand-pool/10' : ''
                            }`}
                            key={client.patient_id}
                          >
                            <td className="px-2 py-2">
                              <button
                                className="block min-w-0 text-left text-xs font-black text-brand-primary hover:underline"
                                onClick={() => openClientProfile(client.patient_id)}
                                type="button"
                              >
                                <span className="block truncate">{client.full_name}</span>
                              </button>
                              <p className="mt-0.5 truncate text-[11px] font-bold text-slate-500">{client.patient_code} / {client.location_name}</p>
                            </td>
                            <td className="px-2 py-2 font-bold text-slate-700">{client.phone_number || '-'}</td>
                            <td className="px-2 py-2 font-bold">{displayDate(client.first_visit)}</td>
                            <td className="px-2 py-2">
                              <p className="font-bold">{displayDate(client.latest_visit)}</p>
                              <p className="mt-0.5 text-xs font-semibold text-slate-500">{formatDaysSince(client.days_since_latest_visit)}</p>
                            </td>
                            <td className="px-2 py-2 font-bold">{formatServiceLength(client.service_days, client.arrived_visits)}</td>
                            <td className="px-2 py-2 font-bold">{number(client.arrived_visits)}</td>
                            <td className="px-2 py-2 font-black text-brand-primary">{money(client.lifetime_spending)}</td>
                            <td className="px-2 py-2 font-bold">{money(client.average_spend_per_arrived_visit)}</td>
                            <td className="px-2 py-2"><Status value={client.status} /></td>
                          </tr>
                        )) : (
                          <tr>
                            <td className="px-4 py-4" colSpan={9}><SmallEmpty label="No clients match these filters." /></td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4">
                    <SmallEmpty label="Open the active clients table when you need row-level detail." />
                  </div>
                )}
                </section>

            </section>

            {isProfileOpen ? (
              <ClientProfileModal
                client={selectedClient as ClientProfileDetail | ClientProfileRow | null}
                loading={profileReport.loading}
                onClose={() => setIsProfileOpen(false)}
              />
            ) : null}
          </>
        ) : (
          <SmallEmpty label="No clients profile report returned." />
        )}
      </ResourceState>
    </div>
  );
}

function PartnersPage() {
  const [search, setSearch] = useState('');
  const [partnerCategory, setPartnerCategory] = useState('all');
  const [partnerStage, setPartnerStage] = useState('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [editingPartner, setEditingPartner] = useState<any | null>(null);

  // States for Tasks
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<string>('medium');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [tasksModalError, setTasksModalError] = useState('');
  const [tasksModalLoading, setTasksModalLoading] = useState(false);
  const [partnerTasks, setPartnerTasks] = useState<any[]>([]);

  // States for Documents
  const [partnerDocs, setPartnerDocs] = useState<any[]>([]);
  const [docsModalLoading, setDocsModalLoading] = useState(false);
  const [docsModalError, setDocsModalError] = useState('');
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [isCreatingReferralId, setIsCreatingReferralId] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const query = new URLSearchParams({
    limit: '40',
    search,
    partner_category: partnerCategory,
    partner_stage: partnerStage,
  }).toString();
  const partners = useResource<any[]>(`/api/crm/partners?${query}`);
  const session = useResource<{ user: { role: string } }>('/api/auth/me');
  const isSuperAdmin = session.data?.user.role === 'super_admin';
  const referralIdReady =
    !!editingPartner
    && !editingPartner.referral_id
    && normalizePartnerStageLabel(editingPartner.partner_stage) === referralReadyPartnerStage
    && partnerDocs.length > 0;
  const referralIdStatus = !editingPartner
    ? 'Save the partner before creating a referral ID.'
    : editingPartner.referral_id
      ? 'Referral ID is attached to this partner.'
      : normalizePartnerStageLabel(editingPartner.partner_stage) !== referralReadyPartnerStage
        ? 'Set Partner Stage to Agreement Signed first.'
        : partnerDocs.length === 0
          ? 'Upload the signed agreement first.'
          : 'Ready to create after confirmation.';

  // Load tasks and documents for the editing partner
  useEffect(() => {
    if (!editingPartner) {
      setPartnerTasks([]);
      setPartnerDocs([]);
      return;
    }
    
    // Load tasks
    setTasksModalLoading(true);
    setTasksModalError('');
    apiRequest<any[]>(`/api/crm/tasks?partner_id=${editingPartner.id}`)
      .then(res => setPartnerTasks(res.data))
      .catch(err => setTasksModalError(normalizeError(err).message))
      .finally(() => setTasksModalLoading(false));

    // Load documents
    setDocsModalLoading(true);
    setDocsModalError('');
    apiRequest<any[]>(`/api/crm/partners/${editingPartner.id}/documents`)
      .then(res => setPartnerDocs(res.data))
      .catch(err => setDocsModalError(normalizeError(err).message))
      .finally(() => setDocsModalLoading(false));
  }, [editingPartner]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = formObject(form);
    const isEdit = !!editingPartner;
    const endpoint = isEdit ? `/api/crm/partners/${editingPartner.id}` : '/api/crm/partners';
    const method = isEdit ? 'PATCH' : 'POST';

    try {
      setActionError('');
      const res = await apiRequest<any>(endpoint, {
        body: JSON.stringify({
          company_name: data.company_name,
          preferred_name: data.preferred_name || null,
          created_at: data.created_at || new Date().toISOString(),
          ...(isSuperAdmin && editingPartner?.referral_id ? { referral_id: data.referral_id || editingPartner.referral_id } : {}),
          partner_category: data.partner_category || 'Clinical',
          partner_stage: data.partner_stage || 'Prospect',
          commission_rate: Number(data.commission_rate) || 0,
          status: data.status || 'active',
          address: data.address || null,
          website: data.website || null,
          notes: data.notes || null,
          
          // Integrated key contact person fields
          key_contact_first_name: data.key_contact_first_name || null,
          key_contact_last_name: data.key_contact_last_name || null,
          key_contact_job_title: data.key_contact_job_title || null,
          key_contact_email: data.key_contact_email || null,
          key_contact_phone: data.key_contact_phone || null,

          // Follow-up scheduling fields
          last_touch_date: data.last_touch_date || null,
          contact_interval: data.contact_interval !== undefined && data.contact_interval !== '' ? Number(data.contact_interval) : 30,
        }),
        method,
      });

      const partner = res.data;

      // Handle partnership document upload if selected
      const fileInput = form.querySelector('input[name="partnership_document"]') as HTMLInputElement;
      const file = fileInput?.files?.[0];
      if (file && partner?.id) {
        const formData = new FormData();
        formData.append('file', file);
        await apiRequest(`/api/crm/partners/${partner.id}/documents`, {
          body: formData,
          method: 'POST'
        });
      }

      form.reset();
      setIsFormOpen(false);
      setEditingPartner(null);
      partners.reload();
    } catch (error) {
      setActionError(normalizeError(error).message);
    }
  }

  async function archive(id: string) {
    try {
      setActionError('');
      await apiRequest(`/api/crm/partners/${id}`, { method: 'DELETE' });
      setIsFormOpen(false);
      setEditingPartner(null);
      partners.reload();
    } catch (error) {
      setActionError(normalizeError(error).message);
    }
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!editingPartner || !newTaskTitle.trim()) return;
    try {
      setTasksModalError('');
      const res = await apiRequest<any>('/api/crm/tasks', {
        body: JSON.stringify({
          title: newTaskTitle,
          priority: newTaskPriority,
          due_date: newTaskDueDate || null,
          partner_id: editingPartner.id,
          status: 'todo'
        }),
        method: 'POST'
      });
      setPartnerTasks(prev => [res.data, ...prev]);
      setNewTaskTitle('');
      setNewTaskDueDate('');
      partners.reload(); // Refresh the list's pending tasks count!
    } catch (err: any) {
      setTasksModalError(normalizeError(err).message);
    }
  }

  async function handleToggleTaskStatus(task: any, currentStatus: string) {
    if (!editingPartner) return;
    const nextStatus = currentStatus === 'done' ? 'todo' : 'done';
    try {
      await apiRequest(`/api/crm/tasks/${task.id}`, {
        body: JSON.stringify({ status: nextStatus }),
        method: 'PATCH'
      });
      setPartnerTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: nextStatus } : t));
      partners.reload(); // Refresh the list's pending tasks count!
    } catch (err) {
      console.error(err);
    }
  }

  async function handleDeleteTask(taskId: string) {
    try {
      await apiRequest(`/api/crm/tasks/${taskId}`, { method: 'DELETE' });
      setPartnerTasks(prev => prev.filter(t => t.id !== taskId));
      partners.reload();
    } catch (err) {
      console.error(err);
    }
  }

  async function handleUploadDoc(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingPartner) return;
    setIsUploadingDoc(true);
    setDocsModalError('');
    const form = e.currentTarget;
    try {
      const res = await apiRequest<any>(`/api/crm/partners/${editingPartner.id}/documents`, {
        body: new FormData(form),
        method: 'POST'
      });
      setPartnerDocs(prev => [res.data, ...prev]);
      form.reset();
      partners.reload(); // Refresh document counts!
    } catch (err: any) {
      setDocsModalError(normalizeError(err).message);
    } finally {
      setIsUploadingDoc(false);
    }
  }

  async function handleCreateReferralId() {
    if (!editingPartner || !referralIdReady) return;
    const confirmed = confirm(`Create a referral ID for ${editingPartner.company_name}?`);
    if (!confirmed) return;

    try {
      setActionError('');
      setIsCreatingReferralId(true);
      const res = await apiRequest<any>(`/api/crm/partners/${editingPartner.id}/referral-id`, {
        method: 'POST'
      });
      setEditingPartner((current: any) => current ? { ...current, ...res.data } : res.data);
      partners.reload();
    } catch (err: any) {
      setActionError(normalizeError(err).message);
    } finally {
      setIsCreatingReferralId(false);
    }
  }

  async function handleDeleteDoc(docId: string) {
    try {
      setPartnerDocs(prev => prev.filter(d => d.id !== docId));
      partners.reload();
    } catch (err) {
      console.error(err);
    }
  }

  const categoryOptions = useMemo(() => {
    return ['all', ...partnerCategoryOptions].map(opt => ({
      label: opt === 'all' ? 'All categories' : normalizePartnerCategoryLabel(opt) || opt,
      value: opt,
    }));
  }, [partnerCategoryOptions]);

  const stageOptions = useMemo(() => {
    return ['all', ...partnerStageOptions].map(opt => ({
      label: opt === 'all' ? 'All stages' : normalizePartnerStageLabel(opt) || opt,
      value: opt,
    }));
  }, [partnerStageOptions]);

  const sortedPartners = useMemo(() => {
    if (!partners.data) return [];
    if (!sortConfig) return partners.data;
    return [...partners.data].sort((a, b) => {
      let valA: any = a[sortConfig.key];
      let valB: any = b[sortConfig.key];
      
      if (sortConfig.key === 'partner_category') {
        valA = normalizePartnerCategoryLabel(a.partner_category);
        valB = normalizePartnerCategoryLabel(b.partner_category);
      } else if (sortConfig.key === 'partner_stage') {
        valA = normalizePartnerStageLabel(a.partner_stage);
        valB = normalizePartnerStageLabel(b.partner_stage);
      }
      
      if (valA === null || valA === undefined) valA = '';
      if (valB === null || valB === undefined) valB = '';
      
      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortConfig.direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      
      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [partners.data, sortConfig]);

  return (
    <div className="space-y-5">
      <Toolbar>
        <SearchField onChange={setSearch} value={search} />
        <CustomSelect
          label="Category"
          value={partnerCategory}
          onChange={setPartnerCategory}
          options={categoryOptions}
          icon={Tag}
        />
        <CustomSelect
          label="Partner Stage"
          value={partnerStage}
          onChange={setPartnerStage}
          options={stageOptions}
          icon={SlidersHorizontal}
        />
      </Toolbar>
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-blackberry/50 backdrop-blur-sm p-4" onClick={() => {
          setIsFormOpen(false);
          setEditingPartner(null);
        }}>
          <div className={`relative w-full bg-white rounded-2xl border border-brand-border shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto ${
            editingPartner ? 'max-w-6xl' : 'max-w-2xl'
          }`} onClick={e => e.stopPropagation()}>
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <h3 className="text-lg font-black text-brand-blackberry">
                {editingPartner ? `Edit Partner: ${editingPartner.company_name}` : "Partner Information"}
              </h3>
              <button
                type="button"
                className="p-1.5 text-slate-400 hover:text-brand-blackberry rounded-lg hover:bg-slate-100 transition"
                onClick={() => {
                  setIsFormOpen(false);
                  setEditingPartner(null);
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left side: Partner information form */}
              <div className={editingPartner ? "lg:col-span-2 space-y-4" : "lg:col-span-3 space-y-4"}>
                <form key={editingPartner ? editingPartner.id : 'new'} className="grid gap-4 md:grid-cols-2" onSubmit={save}>
                  <div className="md:col-span-2">
                    <h3 className="mb-3 text-lg font-black text-brand-primary">Partner Details</h3>
                    <div className="grid gap-3 md:grid-cols-2">
                      <TextInput label="Company name" name="company_name" required defaultValue={editingPartner?.company_name || ''} />
                      <TextInput label="Creation Date" name="created_at" required type="date" defaultValue={editingPartner?.created_at ? editingPartner.created_at.split('T')[0] : new Date().toISOString().split('T')[0]} />
                      <TextInput label="Preferred Name" name="preferred_name" defaultValue={editingPartner?.preferred_name || ''} />
                      <label className="field-label min-w-0">
                        Referral ID
                        {editingPartner?.referral_id && isSuperAdmin ? (
                          <input className="field min-w-0" name="referral_id" defaultValue={editingPartner.referral_id} />
                        ) : (
                          <input className="field min-w-0 bg-slate-50 text-slate-500" readOnly value={editingPartner?.referral_id || 'Not created'} />
                        )}
                        <span className="mt-1 block text-[11px] font-bold text-slate-400">{referralIdStatus}</span>
                      </label>
                      {editingPartner && !editingPartner.referral_id ? (
                        <div className="md:col-span-2">
                          <button
                            className="toolbar-button-primary min-h-[38px] px-4 text-xs font-black disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={!referralIdReady || isCreatingReferralId}
                            onClick={handleCreateReferralId}
                            type="button"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {isCreatingReferralId ? 'Creating Referral ID...' : 'Create Referral ID'}
                          </button>
                        </div>
                      ) : null}
                      <SelectInput label="Category" name="partner_category" options={partnerCategoryOptions} defaultValue={normalizePartnerCategoryLabel(editingPartner?.partner_category)} />
                      <TextInput label="Commission Rate (%)" name="commission_rate" type="number" min="0" max="100" step="0.1" defaultValue={editingPartner?.commission_rate !== undefined ? editingPartner.commission_rate : 0} />
                      <TextInput label="Website" name="website" placeholder="https://" type="url" defaultValue={editingPartner?.website || ''} />
                      <TextInput label="Address" name="address" defaultValue={editingPartner?.address || ''} />
                    </div>
                  </div>
                  
                  <div className="md:col-span-2 border-t border-brand-border pt-4 mt-2">
                    <h3 className="text-lg font-black text-brand-primary mb-3">Key Contact Person Details</h3>
                    <div className="grid gap-3 md:grid-cols-2">
                      <TextInput label="First name" name="key_contact_first_name" defaultValue={editingPartner?.keyContact?.first_name || ''} />
                      <TextInput label="Last name" name="key_contact_last_name" defaultValue={editingPartner?.keyContact?.last_name || ''} />
                      <TextInput label="Job title" name="key_contact_job_title" defaultValue={editingPartner?.keyContact?.job_title || ''} />
                      <TextInput label="Email" name="key_contact_email" type="email" defaultValue={editingPartner?.keyContact?.email || ''} />
                      <TextInput label="Phone" name="key_contact_phone" defaultValue={editingPartner?.keyContact?.phone || ''} />
                    </div>
                  </div>

                  <div className="md:col-span-2 border-t border-brand-border pt-4 mt-2">
                    <h3 className="text-lg font-black text-brand-primary mb-3">Partnership Information</h3>
                    <div className="grid gap-3 md:grid-cols-2">
                      <TextArea label="Notes" name="notes" wide defaultValue={editingPartner?.notes || ''} />
                      <SelectInput label="Status" name="status" options={['active', 'inactive']} defaultValue={editingPartner?.status || 'active'} />
                      <SelectInput label="Partner Stage" name="partner_stage" options={partnerStageOptions} defaultValue={normalizePartnerStageLabel(editingPartner?.partner_stage)} />
                      <TextInput label="Last Touch Date" name="last_touch_date" type="date" defaultValue={editingPartner?.last_touch_date ? editingPartner.last_touch_date.split('T')[0] : ''} />
                      <TextInput label="Contact Interval (days)" name="contact_interval" type="number" min="1" max="365" defaultValue={editingPartner?.contact_interval !== undefined && editingPartner?.contact_interval !== null ? editingPartner.contact_interval : 30} />
                      <div className="md:col-span-2 mt-1">
                        <label className="field-label">
                          Partnership Agreement / Document Upload
                          <input type="file" name="partnership_document" className="field bg-slate-50 text-xs py-1.5" />
                        </label>
                      </div>
                    </div>
                  </div>
                  
                  <div className="md:col-span-2 flex items-center justify-between gap-3 mt-4 border-t border-brand-border pt-4">
                    <div className="flex items-center gap-3">
                      <SubmitRow label={editingPartner ? "Update Partner" : "Create Partner"} />
                      <button
                        className="toolbar-button min-h-[42px] px-6 text-sm font-black"
                        onClick={() => {
                          setIsFormOpen(false);
                          setEditingPartner(null);
                        }}
                        type="button"
                      >
                        Cancel
                      </button>
                    </div>
                    {editingPartner && (
                      <button
                        className="bg-red-50 text-clinic-red hover:bg-red-100 min-h-[42px] px-6 text-sm font-black rounded-lg transition active:scale-95 flex items-center gap-2 border border-red-200"
                        onClick={() => {
                          if (confirm(`Are you sure you want to archive ${editingPartner.company_name}?`)) {
                            archive(editingPartner.id);
                          }
                        }}
                        type="button"
                      >
                        <Trash2 className="h-4 w-4" /> Archive Partner
                      </button>
                    )}
                  </div>
                </form>
              </div>
              
              {/* Right side: referral tasks and documents lists (only visible when editing a partner). */}
              {editingPartner && (
                <div className="space-y-6 border-t lg:border-t-0 lg:border-l border-brand-border pt-6 lg:pt-0 lg:pl-6">
                  <div className="surface-panel p-4 rounded-xl border border-brand-border bg-slate-50/50">
                    <div className="mb-3">
                      <p className="text-[10px] font-black uppercase text-brand-primary">Referral Tasks</p>
                      <h4 className="text-sm font-black text-brand-primary">Referral Tasks</h4>
                    </div>
                    
                    <form onSubmit={handleCreateTask} className="grid gap-2 bg-white p-3 rounded-lg border border-brand-border mb-3">
                      <input 
                        className="field text-xs py-1.5" 
                        placeholder="Add quick task..." 
                        required 
                        value={newTaskTitle} 
                        onChange={e => setNewTaskTitle(e.target.value)} 
                      />
                      <div className="flex gap-2 justify-between">
                        <select 
                          className="field text-xs py-1 px-2 min-h-[32px] w-1/2" 
                          value={newTaskPriority} 
                          onChange={e => setNewTaskPriority(e.target.value)}
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                        <input 
                          className="field text-xs py-1 px-2 min-h-[32px] w-1/2" 
                          type="date" 
                          value={newTaskDueDate} 
                          onChange={e => setNewTaskDueDate(e.target.value)} 
                        />
                      </div>
                      <button type="submit" className="toolbar-button-primary min-h-[32px] text-xs justify-center">
                        <Plus className="h-3 w-3" /> Add Task
                      </button>
                    </form>

                    {tasksModalError && <p className="text-xs font-bold text-clinic-red mb-2">{tasksModalError}</p>}
                    
                    <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                      {tasksModalLoading ? (
                        <p className="text-xs text-slate-400 animate-pulse py-2 text-center">Loading tasks...</p>
                      ) : partnerTasks.length === 0 ? (
                        <p className="text-xs font-bold text-slate-400 border border-dashed border-brand-border rounded-lg p-3 text-center">No tasks assigned yet.</p>
                      ) : (
                        <div className="divide-y divide-brand-border">
                          {partnerTasks.map(task => {
                            const isDone = task.status === 'done';
                            return (
                              <div key={task.id} className="flex items-center justify-between py-1.5 gap-2">
                                <label className="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
                                  <input
                                    type="checkbox"
                                    checked={isDone}
                                    onChange={() => handleToggleTaskStatus(task, task.status)}
                                    className="mt-0.5 h-3.5 w-3.5 rounded border-brand-border text-brand-primary focus:ring-brand-primary cursor-pointer"
                                  />
                                  <div className="min-w-0">
                                    <span className={`text-xs font-bold block leading-snug ${isDone ? 'line-through text-slate-400' : 'text-brand-blackberry'}`}>
                                      {task.title}
                                    </span>
                                    <div className="flex gap-1.5 mt-0.5 items-center">
                                      <span className={`text-[8px] font-black uppercase px-1 rounded leading-none ${
                                        task.priority === 'critical' ? 'bg-red-50 text-red-700' :
                                        task.priority === 'high' ? 'bg-amber-50 text-clinic-amber' :
                                        'bg-brand-lavender/30 text-brand-primary'
                                      }`}>
                                        {task.priority}
                                      </span>
                                      {task.due_date && <span className="text-[9px] font-bold text-slate-400">Due: {task.due_date}</span>}
                                    </div>
                                  </div>
                                </label>
                                <button
                                  aria-label={`Delete task ${task.title}`}
                                  className="p-1 hover:text-clinic-red text-slate-400 transition"
                                  onClick={() => handleDeleteTask(task.id)}
                                  type="button"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Referral Documents Component */}
                  <div className="surface-panel p-4 rounded-xl border border-brand-border bg-slate-50/50">
                    <div className="mb-3">
                      <p className="text-[10px] font-black uppercase text-brand-primary">Credentials & Contracts</p>
                      <h4 className="text-sm font-black text-brand-primary">Partner Documents</h4>
                    </div>
                    
                    <form onSubmit={handleUploadDoc} className="grid gap-2 bg-white p-3 rounded-lg border border-brand-border mb-3">
                      <input type="file" name="file" required className="field text-xs py-1 bg-slate-50" />
                      <button type="submit" className="toolbar-button-primary min-h-[32px] text-xs justify-center" disabled={isUploadingDoc}>
                        <FileUp className="h-3 w-3" /> {isUploadingDoc ? 'Uploading...' : 'Upload Document'}
                      </button>
                    </form>

                    {docsModalError && <p className="text-xs font-bold text-clinic-red mb-2">{docsModalError}</p>}
                    
                    <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                      {docsModalLoading ? (
                        <p className="text-xs text-slate-400 animate-pulse py-2 text-center">Loading files...</p>
                      ) : partnerDocs.length === 0 ? (
                        <p className="text-xs font-bold text-slate-400 border border-dashed border-brand-border rounded-lg p-3 text-center">No documents uploaded.</p>
                      ) : (
                        <div className="divide-y divide-brand-border">
                          {partnerDocs.map(doc => (
                            <div key={doc.id} className="flex items-center justify-between py-1.5 gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <FileText className="h-4 w-4 text-brand-primary shrink-0" />
                                <div className="min-w-0">
                                  <span className="text-xs font-bold block truncate text-brand-blackberry" title={doc.file_name}>
                                    {doc.file_name}
                                  </span>
                                  <span className="text-[9px] font-bold text-slate-400 block mt-0.5">
                                    {new Date(doc.created_at).toLocaleDateString()}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                <a
                                  href={doc.file_path}
                                  download={doc.file_name}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 hover:text-brand-primary text-slate-400 transition"
                                  title="Download"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                                <button
                                  aria-label={`Delete document ${doc.file_name}`}
                                  className="p-1 hover:text-clinic-red text-slate-400 transition"
                                  onClick={() => handleDeleteDoc(doc.id)}
                                  type="button"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      )}
      <ActionError message={actionError} />
      <div className="surface-panel p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-brand-border pb-3 gap-3">
          <div>
            <h3 className="text-lg font-black text-brand-blackberry">Referral Partners Table</h3>
            <p className="text-xs font-bold text-slate-400 mt-0.5">Manage referral partners by category and pipeline stage.</p>
          </div>
          <button
            className="toolbar-button-primary min-h-[38px] px-4 text-xs font-black flex items-center gap-1.5 self-start sm:self-auto"
            onClick={() => {
              setEditingPartner(null);
              setIsFormOpen(current => !current);
            }}
            type="button"
          >
            <Plus className="h-3.5 w-3.5" /> Add Partner
          </button>
        </div>
        
        <ResourceState error={partners.error} loading={partners.loading}>
          <RecordTable
            maxHeight="calc(100vh - 280px)"
            empty="No partners match the current filters."
            headers={[
              <SortableHeader key="name" label="Name" sortKey="company_name" currentSort={sortConfig} onSort={handleSort} />,
              <SortableHeader key="referral_id" label="Referral ID" sortKey="referral_id" currentSort={sortConfig} onSort={handleSort} />,
              <SortableHeader key="category" label="Partner Category" sortKey="partner_category" currentSort={sortConfig} onSort={handleSort} />,
              <SortableHeader key="stage" label="Partner Stage" sortKey="partner_stage" currentSort={sortConfig} onSort={handleSort} />,
              <SortableHeader key="status" label="Status" sortKey="status" currentSort={sortConfig} onSort={handleSort} />,
              <SortableHeader key="last_touch" label="Last Touch" sortKey="last_touch_date" currentSort={sortConfig} onSort={handleSort} />,
              <SortableHeader key="next_follow_up" label="Next Follow Up" sortKey="next_follow_up" currentSort={sortConfig} onSort={handleSort} />
            ]}
            rows={sortedPartners.map(partner => {
              return [
                <div key="name" className="min-w-[200px]">
                  <button
                    onClick={() => {
                      setEditingPartner(partner);
                      setIsFormOpen(true);
                    }}
                    className="text-left font-black text-brand-primary hover:underline hover:text-brand-blackberry transition"
                    type="button"
                  >
                    {partner.company_name}
                  </button>
                </div>,
                <div key="referral_id" className="min-w-[118px]">
                  {partner.referral_id ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-black text-slate-500 bg-brand-surface border border-brand-border rounded px-1.5 py-0.5 leading-none">
                      {partner.referral_id}
                      <button
                        className="p-0.5 hover:text-brand-primary active:scale-95 text-slate-400 transition"
                        title="Copy Referral ID"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(partner.referral_id);
                        }}
                        type="button"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </span>
                  ) : (
                    <span className="text-slate-400 font-bold">-</span>
                  )}
                </div>,
                <div key="category" className="min-w-[96px]">
                  <span className="status-pill bg-brand-lavender/35 text-brand-primary text-[10px] font-black leading-none py-0.5 px-1.5">
                    {normalizePartnerCategoryLabel(partner.partner_category)}
                  </span>
                </div>,
                <div key="partner_stage" className="min-w-[150px]">
                  <span className="status-pill bg-brand-pool/25 text-brand-blackberry text-[10px] font-black leading-none py-0.5 px-1.5">
                    {normalizePartnerStageLabel(partner.partner_stage)}
                  </span>
                </div>,
                <Status key="status" value={partner.status} />,
                <div key="last_touch" className="min-w-[92px] text-xs font-bold text-slate-600">
                  {partner.last_touch_date ? new Date(partner.last_touch_date).toLocaleDateString('en-GB') : '-'}
                </div>,
                <div key="next_follow_up" className="min-w-[116px] text-xs font-bold">
                  {partner.next_follow_up ? (
                    <span className={new Date(partner.next_follow_up) < new Date() ? 'text-clinic-red' : 'text-slate-600'}>
                      {new Date(partner.next_follow_up).toLocaleDateString('en-GB')}
                      {new Date(partner.next_follow_up) < new Date() && ' (Overdue)'}
                    </span>
                  ) : '-'}
                </div>
              ];
            })}
          />
        </ResourceState>
      </div>
    </div>
  );
}

function PipelinePage() {
  const board = useResource<PipelineBoard>('/api/crm/pipeline');
  const [actionError, setActionError] = useState('');
  const [activePartnerDropdown, setActivePartnerDropdown] = useState<string | null>(null);

  async function move(id: string, partnerStage: PartnerStage) {
    try {
      await apiRequest(`/api/crm/pipeline/${id}`, {
        body: JSON.stringify({ partner_stage: partnerStage }),
        method: 'PATCH',
      });
      board.reload();
    } catch (error) {
      setActionError(normalizeError(error).message);
    }
  }

  return (
    <div className="space-y-5">
      <ActionError message={actionError} />
      {activePartnerDropdown && (
        <div
          className="fixed inset-0 z-40 bg-transparent"
          onClick={() => setActivePartnerDropdown(null)}
        />
      )}
      <ResourceState error={board.error} loading={board.loading}>
        <div className="overflow-x-auto pb-4">
          <section className="flex gap-3 min-w-[1000px] lg:grid lg:grid-cols-5 lg:min-w-0">
            {partnerStageOptions.map(stage => {
              const column = board.data?.stages[stage];
              return (
                <article className="surface-panel min-w-0 p-3 flex-1 shrink-0 flex flex-col h-[calc(100vh-280px)] min-h-[500px]" key={stage}>
                  <div className="border-b border-brand-border pb-3 shrink-0">
                    <p className="text-lg font-black text-brand-primary leading-tight">{stage}</p>
                    <p className="mt-1 text-xs font-semibold leading-snug text-slate-500">{PARTNER_STAGE_DESCRIPTIONS[stage]}</p>
                    <p className="mt-2 text-base font-black text-brand-purple">{number(column?.count || 0)} partners</p>
                  </div>
                  <div className="mt-3 flex-1 overflow-y-auto pr-1 -mr-1 grid gap-2 content-start">
                    {(column?.partners || []).length === 0 ? <SmallEmpty label="No partners" /> : column?.partners.map(partner => (
                      <div
                        className="relative group rounded-xl border border-brand-border bg-white p-3 space-y-3 hover:shadow-md hover:border-brand-primary hover:bg-slate-50/40 transition duration-200 cursor-pointer"
                        key={partner.id}
                        onClick={() => setActivePartnerDropdown(activePartnerDropdown === partner.id ? null : partner.id)}
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-black text-brand-blackberry group-hover:text-brand-primary transition-colors leading-tight break-words">{partner.company_name}</p>
                          {partner.preferred_name ? (
                            <p className="text-[10px] font-bold text-slate-400 leading-tight">{partner.preferred_name}</p>
                          ) : null}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-border/40">
                          <p className="text-[10px] font-bold text-slate-500 flex items-center gap-1 min-w-0">
                            <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                            <span className="truncate">{partner.contact_name || normalizePartnerCategoryLabel(partner.partner_category)}</span>
                          </p>
                        </div>

                        {activePartnerDropdown === partner.id && (
                          <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-50 flex flex-col gap-1 p-1.5 bg-white border border-brand-border rounded-xl shadow-xl animate-in fade-in duration-100">
                            <div className="flex flex-col gap-0.5 max-h-[180px] overflow-y-auto scrollbar-thin">
                              {partnerStageOptions.map(nextStage => (
                                <button
                                  key={nextStage}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    move(partner.id, nextStage);
                                    setActivePartnerDropdown(null);
                                  }}
                                  className={`w-full text-left px-2.5 py-1.5 text-[10px] font-bold rounded-lg transition duration-150 ${
                                    normalizePartnerStageLabel(partner.partner_stage) === nextStage
                                      ? 'bg-brand-primary text-white font-black'
                                      : 'text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  {nextStage}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      </ResourceState>
    </div>
  );
}

function TasksPage({ embedded = false }: { embedded?: boolean }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const partners = useResource<Partner[]>('/api/crm/partners?status=active&limit=100');
  const params = new URLSearchParams({ limit: '40', priority, search, status });
  const tasks = useResource<Task[]>(`/api/crm/tasks?${params.toString()}`);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = formObject(form);
    try {
      await apiRequest('/api/crm/tasks', {
        body: JSON.stringify({
          description: data.description || null,
          due_date: data.due_date || null,
          partner_id: data.partner_id || null,
          priority: data.priority || 'medium',
          status: data.status || 'todo',
          title: data.title,
        }),
        method: 'POST',
      });
      form.reset();
      setIsFormOpen(false);
      tasks.reload();
    } catch (error) {
      setActionError(normalizeError(error).message);
    }
  }

  async function updateStatus(id: string, nextStatus: TaskStatus) {
    try {
      await apiRequest(`/api/crm/tasks/${id}`, {
        body: JSON.stringify({ status: nextStatus }),
        method: 'PATCH',
      });
      tasks.reload();
    } catch (error) {
      setActionError(normalizeError(error).message);
    }
  }

  async function remove(id: string) {
    try {
      await apiRequest(`/api/crm/tasks/${id}`, { method: 'DELETE' });
      tasks.reload();
    } catch (error) {
      setActionError(normalizeError(error).message);
    }
  }

  return (
    <div className="space-y-5">
      <Toolbar>
        <SearchField onChange={setSearch} value={search} />
        <Select value={status} onChange={setStatus} options={['all', ...taskStatuses]} label="Filter Status" />
        <Select value={priority} onChange={setPriority} options={['all', ...taskPriorities]} label="Filter Priority" />
      </Toolbar>
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-blackberry/50 backdrop-blur-sm p-4" onClick={() => setIsFormOpen(false)}>
          <div className="relative w-full max-w-xl bg-white rounded-2xl border border-brand-border shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <h3 className="text-lg font-black text-brand-blackberry">Create Task</h3>
              <button
                type="button"
                className="p-1.5 text-slate-400 hover:text-brand-blackberry rounded-lg hover:bg-slate-100 transition"
                onClick={() => setIsFormOpen(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form className="grid gap-3 md:grid-cols-2" onSubmit={create}>
              <TextInput label="Title" name="title" required />
              <TextInput label="Due date" name="due_date" type="date" />
              <SelectInput label="Status" name="status" options={taskStatuses} />
              <SelectInput label="Priority" name="priority" options={taskPriorities} />
              <SelectPartnerInput partners={partners.data || []} />
              <TextArea label="Description" name="description" />
              <div className="md:col-span-2 flex items-center justify-end gap-3 mt-4 border-t border-brand-border pt-4">
                <button
                  className="toolbar-button min-h-[42px] px-6 text-sm font-black"
                  onClick={() => setIsFormOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button className="toolbar-button-primary min-h-[42px] px-6 text-sm font-black flex items-center gap-2" type="submit">
                  <CheckCircle2 className="h-4 w-4" />
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ActionError message={actionError} />
      
      <div className="surface-panel p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-brand-border pb-3 gap-3">
          <div>
            <h3 className="text-lg font-black text-brand-blackberry">Tasks Checklist</h3>
            <p className="text-xs font-bold text-slate-400 mt-0.5">Manage and track your day-to-day CRM actions and priorities</p>
          </div>
          <button
            className="toolbar-button-primary min-h-[38px] px-4 text-xs font-black flex items-center gap-1.5 self-start sm:self-auto"
            onClick={() => setIsFormOpen(current => !current)}
            type="button"
          >
            <Plus className="h-3.5 w-3.5" /> New Task
          </button>
        </div>

        <ResourceState error={tasks.error} loading={tasks.loading}>
          <RecordTable
            empty="No tasks match the current filters."
            headers={['Title', 'Description', 'Partner', 'Status', 'Priority', '']}
            rows={(tasks.data || []).map(task => [
              <div key="task" className="min-w-[180px]">
                <span className="font-black text-brand-blackberry block leading-snug">{task.title}</span>
                {task.due_date && (
                  <span className="text-[10px] font-bold text-slate-400 block mt-0.5">
                    Due: {task.due_date}
                  </span>
                )}
              </div>,
              <div key="description" className="text-xs font-bold text-slate-500 max-w-[320px] whitespace-pre-wrap leading-relaxed">
                {task.description || <span className="text-slate-400 font-normal italic">No description</span>}
              </div>,
              <span key="partner" className="text-xs font-bold text-slate-700">{task.partner_name || '-'}</span>,
              <select
                aria-label={`Update ${task.title} status`}
                className="field min-h-8 min-w-[128px] px-2 text-xs"
                key="status"
                onChange={event => updateStatus(task.id, event.target.value as TaskStatus)}
                value={task.status}
              >
                {taskStatuses.map(nextStatus => (
                  <option key={nextStatus} value={nextStatus}>
                    {titleCase(nextStatus)}
                  </option>
                ))}
              </select>,
              <Status key="priority" value={task.priority} />,
              <IconButton key="delete" label={`Delete ${task.title}`} onClick={() => remove(task.id)} />,
            ])}
          />
        </ResourceState>
      </div>
    </div>
  );
}

type ReferralReport = {
  partners: Array<{
    channel: string;
    clientSourceCategory: string;
    clientSourceDetail?: string | null;
    commissionOwed: number;
    commissionRate: number;
    firstVisitRevenue: number;
    firstVisitSessionsTotal: number;
    partnerId: string;
    partnerName: string;
    referralId?: string | null;
    totalPatients: number;
    totalRevenue: number;
    totalSessions: number;
    averageFirstVisitSessions?: number;
    monthly: Array<{
      channel: string;
      firstVisitRevenue: number;
      month: string;
      year: number;
      referralRevenue: number;
      referralPatients: number;
      referralSessions: number;
      firstVisitSessionsTotal: number;
      averageFirstVisitSessions: number;
    }>;
  }>;
  channelMonthlyPerformance: Array<{
    year: number;
    month: number;
    monthLabel: string;
    clinicalPatients: number;
    nonClinicalPatients: number;
    clinicalAverageFirstVisitSessions: number;
    nonClinicalAverageFirstVisitSessions: number;
  }>;
  monthlyPatientTrend: Array<{
    year: number;
    month: number;
    monthLabel: string;
    referredPatients: number;
  }>;
  totals: {
    averageFirstVisitSessions: number;
    totalCommission: number;
    totalFirstVisitSessions?: number;
    totalFirstVisitRevenue: number;
    totalPatients: number;
    totalRevenue: number;
    totalSessions: number;
  };
};

type ReferralPartnerRankFilter = 'all' | 'top-5-best' | 'top-10-best' | 'top-5-worst' | 'top-10-worst';
type ReferralTrendMetric = 'firstVisitRevenue' | 'lifetimeRevenue' | 'firstVisitSessions' | 'referredClients';
type ReferralChannelTrendRow = {
  clinical: number;
  month: number;
  monthLabel: string;
  nonClinical: number;
  year: number;
};
type ReferralPricePerSessionStats = {
  all: number;
  clinical: number;
  nonClinical: number;
};
type FilteredReferralReport = Omit<ReferralReport, 'channelMonthlyPerformance' | 'monthlyPatientTrend'> & {
  pricePerSession: ReferralPricePerSessionStats;
  referralChannelTrend: ReferralChannelTrendRow[];
};



function ReferralPerformancePage() {
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerRankFilter, setPartnerRankFilter] = useState<ReferralPartnerRankFilter>('all');
  const [selectedChannel, setSelectedChannel] = useState('all');
  const [trendMetric, setTrendMetric] = useState<ReferralTrendMetric>('firstVisitRevenue');
  const [fromMonth, setFromMonth] = useState(() => {
    const todayDate = new Date();
    const mm = String(todayDate.getMonth() + 1).padStart(2, '0');
    return `${todayDate.getFullYear()}-${mm}`;
  });
  const [toMonth, setToMonth] = useState(() => {
    const todayDate = new Date();
    const mm = String(todayDate.getMonth() + 1).padStart(2, '0');
    return `${todayDate.getFullYear()}-${mm}`;
  });
  const report = useResource<unknown>('/api/crm/referral-performance');

  const { from, to } = useMemo(() => {
    const normalizedFrom = fromMonth <= toMonth ? fromMonth : toMonth;
    const normalizedTo = fromMonth <= toMonth ? toMonth : fromMonth;
    const start = new Date(Number(normalizedFrom.slice(0, 4)), Number(normalizedFrom.slice(5, 7)) - 1, 1);
    const end = new Date(Number(normalizedTo.slice(0, 4)), Number(normalizedTo.slice(5, 7)), 0);

    return {
      from: toDateInput(start),
      to: toDateInput(end),
    };
  }, [fromMonth, toMonth]);



  const channelOptions = useMemo(() => {
    if (!report.data) return ['Clinical', 'Non-Clinical'];
    const channels = new Set((report.data as ReferralReport).partners.map(p => p.channel).filter(Boolean));
    return ['Clinical', 'Non-Clinical', ...[...channels].filter(channel => !['Clinical', 'Non-Clinical'].includes(channel))];
  }, [report.data]);

  const partnerRankOptions = useMemo(() => [
    { label: 'All', value: 'all' },
    { label: 'Top 5 best', value: 'top-5-best' },
    { label: 'Top 10 best', value: 'top-10-best' },
    { label: 'Top 5 worst', value: 'top-5-worst' },
    { label: 'Top 10 worst', value: 'top-10-worst' },
  ], []);

  const channelFilterOptions = useMemo(() => [
    { label: 'All channels', value: 'all' },
    ...channelOptions.map(channel => ({ label: channel, value: channel })),
  ], [channelOptions]);

  const trendMetricOptions = useMemo(() => [
    { label: 'First-visit revenue', value: 'firstVisitRevenue' },
    { label: 'Lifetime revenue', value: 'lifetimeRevenue' },
    { label: 'Sessions sold at first visit', value: 'firstVisitSessions' },
    { label: 'Referred clients', value: 'referredClients' },
  ], []);

  const filteredReport = useMemo(() => {
    if (!report.data) return null;
    const r = report.data as ReferralReport;
    
    const selectedFromMonth = from.substring(0, 7);
    const selectedToMonth = to.substring(0, 7);
    const search = partnerSearch.trim().toLowerCase();

    const scopedPartners = r.partners
      .filter(p => !search
        || p.partnerName.toLowerCase().includes(search)
        || String(p.referralId || '').toLowerCase().includes(search)
        || String(p.clientSourceDetail || '').toLowerCase().includes(search))
      .filter(p => selectedChannel === 'all' || p.channel === selectedChannel);

    const dateFilteredPartners = scopedPartners.map(p => {
      const matchedEntries = p.monthly.filter(m => {
        const entryMonth = referralMonthKey(m.month, m.year);
        return entryMonth >= selectedFromMonth && entryMonth <= selectedToMonth;
      });

      const revenue = matchedEntries.reduce((sum, e) => sum + e.referralRevenue, 0);
      const firstVisitRevenue = matchedEntries.reduce((sum, e) => sum + e.firstVisitRevenue, 0);
      const patients = matchedEntries.reduce((sum, e) => sum + e.referralPatients, 0);
      const sessions = matchedEntries.reduce((sum, e) => sum + e.referralSessions, 0);
      const firstVisitSessionsTotal = matchedEntries.reduce((sum, e) => sum + e.firstVisitSessionsTotal, 0);
      const commission = revenue * (p.commissionRate / 100);

      return {
        ...p,
        totalRevenue: revenue,
        firstVisitRevenue,
        totalPatients: patients,
        totalSessions: sessions,
        firstVisitSessionsTotal,
        commissionOwed: commission,
        averageFirstVisitSessions: patients > 0 ? firstVisitSessionsTotal / patients : 0,
        monthly: matchedEntries,
      };
    });

    const filteredPartners = applyReferralPartnerRankFilter(dateFilteredPartners, partnerRankFilter);

    const totalFirstVisitSessions = filteredPartners.reduce((sum, p) => sum + p.firstVisitSessionsTotal, 0);
    const totalPatients = filteredPartners.reduce((sum, p) => sum + p.totalPatients, 0);
    const totals = {
      totalRevenue: filteredPartners.reduce((sum, p) => sum + p.totalRevenue, 0),
      totalFirstVisitRevenue: filteredPartners.reduce((sum, p) => sum + p.firstVisitRevenue, 0),
      totalPatients,
      totalSessions: filteredPartners.reduce((sum, p) => sum + p.totalSessions, 0),
      totalFirstVisitSessions,
      averageFirstVisitSessions: totalPatients > 0 ? totalFirstVisitSessions / totalPatients : 0,
      totalCommission: filteredPartners.reduce((sum, p) => sum + p.commissionOwed, 0),
    };

    return {
      partners: filteredPartners,
      referralChannelTrend: referralChannelTrend(filteredPartners, trendMetric),
      totals,
      pricePerSession: referralPricePerSession(filteredPartners),
    };
  }, [report.data, partnerSearch, partnerRankFilter, selectedChannel, trendMetric, from, to]);

  return (
    <div className="space-y-5">
      <Toolbar className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 items-end">
        {!!report.data && (
          <>
            <MonthRangePicker
              fromMonth={fromMonth}
              toMonth={toMonth}
              onChange={(fromVal, toVal) => {
                setFromMonth(fromVal);
                setToMonth(toVal);
              }}
              label="Select month range"
            />

            <CustomSelect
              label="Partner"
              value={partnerRankFilter}
              onChange={(val: string) => setPartnerRankFilter(val as ReferralPartnerRankFilter)}
              options={partnerRankOptions}
              icon={UserCheck}
            />
            <CustomSelect
              label="Referral channel"
              value={selectedChannel}
              onChange={setSelectedChannel}
              options={channelFilterOptions}
              icon={SlidersHorizontal}
            />
            <CustomSelect
              label="Trend metric"
              value={trendMetric}
              onChange={(val: string) => setTrendMetric(val as ReferralTrendMetric)}
              options={trendMetricOptions}
              icon={CircleDollarSign}
            />

            <label className="field-label w-full min-w-0">
              Search
              <span className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className="field pl-10"
                  onChange={event => setPartnerSearch(event.target.value)}
                  placeholder="Search partner or ID"
                  type="search"
                  value={partnerSearch}
                />
              </span>
            </label>
          </>
        )}
      </Toolbar>
      <ResourceState error={report.error} loading={report.loading}>
        <ReferralReportView report={filteredReport} trendMetric={trendMetric} />
      </ResourceState>
    </div>
  );
}

function ReferralReportView({ report, trendMetric }: { report: FilteredReferralReport | null; trendMetric: ReferralTrendMetric }) {
  if (!report) return <SmallEmpty label="No referral report returned." />;
  return (
    <div className="space-y-4">
      <section className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
        <SummaryCard icon={CircleDollarSign} label="Lifetime revenue from referrals" value={money(report.totals.totalRevenue)} />
        <SummaryCard icon={CircleDollarSign} label="First-visit revenue from referrals" value={money(report.totals.totalFirstVisitRevenue)} />
        <SummaryCard icon={Users} label="Referred clients" value={number(report.totals.totalPatients)} />
        <SummaryCard icon={ClipboardList} label="First-visit sessions sold" value={number(report.totals.totalFirstVisitSessions || 0)} />
        <SummaryCard icon={CheckCircle2} label="Avg sessions sold at first visit" value={number(report.totals.averageFirstVisitSessions, 1)} />
      </section>
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <ReferralChannelTrendChart rows={report.referralChannelTrend} trendMetric={trendMetric} />
        <ReferralPricePerSessionCards stats={report.pricePerSession} />
      </section>
      <RecordTable
        empty="No referral partner rows returned."
        maxHeight="calc(100vh - 360px)"
        headers={['Partner', 'Referral ID', 'Channel', 'Clients', 'Lifetime revenue', 'First-visit revenue', 'First-visit sessions sold', 'Avg sessions sold at first visit']}
        rows={report.partners.map(row => [
          <Strong key="partner">{row.partnerName}</Strong>,
          <span key="referral-id" className="font-black text-brand-primary">{row.referralId || row.clientSourceDetail || '-'}</span>,
          <Status key="channel" value={row.channel} />,
          number(row.totalPatients),
          money(row.totalRevenue),
          money(row.firstVisitRevenue),
          number(row.firstVisitSessionsTotal),
          number(row.averageFirstVisitSessions || 0, 1),
        ])}
      />
    </div>
  );
}

const referralMonthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function referralMonthParts(month: string, fallbackYear = 0) {
  const value = String(month || '');
  const year = Number(value.slice(0, 4)) || fallbackYear;
  const monthNumber = Number(value.slice(5, 7)) || 1;
  return {
    year,
    month: monthNumber,
    monthLabel: referralMonthLabels[Math.max(0, Math.min(11, monthNumber - 1))],
  };
}

function referralMonthKey(month: string, fallbackYear = 0) {
  const parts = referralMonthParts(month, fallbackYear);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}`;
}

function applyReferralPartnerRankFilter(partners: ReferralReport['partners'], filter: ReferralPartnerRankFilter) {
  const ordered = [...partners].sort((a, b) => {
    const revenueDelta = b.firstVisitRevenue - a.firstVisitRevenue;
    if (revenueDelta !== 0) return revenueDelta;
    const clientDelta = b.totalPatients - a.totalPatients;
    if (clientDelta !== 0) return clientDelta;
    return a.partnerName.localeCompare(b.partnerName);
  });

  if (filter === 'top-5-best') return ordered.slice(0, 5);
  if (filter === 'top-10-best') return ordered.slice(0, 10);

  if (filter === 'top-5-worst' || filter === 'top-10-worst') {
    const limit = filter === 'top-5-worst' ? 5 : 10;
    return [...ordered]
      .sort((a, b) => a.firstVisitRevenue - b.firstVisitRevenue || a.totalPatients - b.totalPatients || a.partnerName.localeCompare(b.partnerName))
      .slice(0, limit);
  }

  return ordered;
}

function referralTrendValue(row: ReferralReport['partners'][number]['monthly'][number], trendMetric: ReferralTrendMetric) {
  if (trendMetric === 'firstVisitRevenue') return row.firstVisitRevenue;
  if (trendMetric === 'lifetimeRevenue') return row.referralRevenue;
  if (trendMetric === 'firstVisitSessions') return row.firstVisitSessionsTotal;
  return row.referralPatients;
}

function referralChannelTrend(partners: ReferralReport['partners'], trendMetric: ReferralTrendMetric): ReferralChannelTrendRow[] {
  const grouped = new Map<string, ReferralChannelTrendRow>();

  for (const partner of partners) {
    for (const row of partner.monthly) {
      const parts = referralMonthParts(row.month, row.year);
      const key = `${parts.year}-${parts.month}`;
      const current = grouped.get(key) || { ...parts, clinical: 0, nonClinical: 0 };
      const value = referralTrendValue(row, trendMetric);

      if (row.channel === 'Non-Clinical') {
        current.nonClinical += value;
      } else {
        current.clinical += value;
      }

      grouped.set(key, current);
    }
  }

  return [...grouped.values()].sort((a, b) => a.year - b.year || a.month - b.month);
}

function referralPricePerSession(partners: ReferralReport['partners']): ReferralPricePerSessionStats {
  const totals = partners.reduce(
    (sum, partner) => {
      sum.allRevenue += partner.firstVisitRevenue;
      sum.allSessions += partner.firstVisitSessionsTotal;

      if (partner.channel === 'Non-Clinical') {
        sum.nonClinicalRevenue += partner.firstVisitRevenue;
        sum.nonClinicalSessions += partner.firstVisitSessionsTotal;
      } else {
        sum.clinicalRevenue += partner.firstVisitRevenue;
        sum.clinicalSessions += partner.firstVisitSessionsTotal;
      }

      return sum;
    },
    {
      allRevenue: 0,
      allSessions: 0,
      clinicalRevenue: 0,
      clinicalSessions: 0,
      nonClinicalRevenue: 0,
      nonClinicalSessions: 0,
    }
  );

  return {
    all: totals.allSessions > 0 ? totals.allRevenue / totals.allSessions : 0,
    clinical: totals.clinicalSessions > 0 ? totals.clinicalRevenue / totals.clinicalSessions : 0,
    nonClinical: totals.nonClinicalSessions > 0 ? totals.nonClinicalRevenue / totals.nonClinicalSessions : 0,
  };
}

function referralTrendMetricLabel(trendMetric: ReferralTrendMetric) {
  if (trendMetric === 'firstVisitRevenue') return 'First-visit revenue';
  if (trendMetric === 'lifetimeRevenue') return 'Lifetime revenue';
  if (trendMetric === 'firstVisitSessions') return 'Sessions sold at first visit';
  return 'Referred clients';
}

function formatReferralTrendValue(value: number, trendMetric: ReferralTrendMetric) {
  if (trendMetric === 'firstVisitRevenue' || trendMetric === 'lifetimeRevenue') return money(value);
  if (trendMetric === 'firstVisitSessions') return number(value);
  return number(value);
}

function isReferralMoneyMetric(trendMetric: ReferralTrendMetric) {
  return trendMetric === 'firstVisitRevenue' || trendMetric === 'lifetimeRevenue';
}

function ReferralChannelTrendChart({ rows, trendMetric }: { rows: ReferralChannelTrendRow[]; trendMetric: ReferralTrendMetric }) {
  const chartRows = rows.filter(row => row.clinical > 0 || row.nonClinical > 0);
  const labels = chartRows.map(row => `${row.monthLabel} ${row.year}`);
  const metricLabel = referralTrendMetricLabel(trendMetric);
  const clinicalTotal = chartRows.reduce((sum, row) => sum + row.clinical, 0);
  const nonClinicalTotal = chartRows.reduce((sum, row) => sum + row.nonClinical, 0);
  const trendTotal = clinicalTotal + nonClinicalTotal;
  const clinicalPercent = trendTotal > 0 ? (clinicalTotal / trendTotal) * 100 : 0;
  const nonClinicalPercent = trendTotal > 0 ? (nonClinicalTotal / trendTotal) * 100 : 0;
  const datasetOptions = [
    {
      label: 'Clinical',
      data: chartRows.map(row => row.clinical),
      borderColor: '#003399',
      backgroundColor: '#003399',
    },
    {
      label: 'Non-Clinical',
      data: chartRows.map(row => row.nonClinical),
      borderColor: '#49A078',
      backgroundColor: '#49A078',
    },
  ].filter(dataset => dataset.data.some(value => value > 0));

  const data = {
    labels,
    datasets: datasetOptions.map(dataset => ({
      ...dataset,
      borderWidth: 3,
      pointBackgroundColor: '#FFFFFF',
      pointBorderColor: dataset.borderColor,
      pointBorderWidth: 2,
      pointRadius: 4,
      pointHoverRadius: 6,
      tension: 0.32,
    })),
  };

  const options = {
    interaction: {
      intersect: false,
      mode: 'index' as const,
    },
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          boxHeight: 10,
          boxWidth: 10,
          color: '#2C2A4A',
          font: { size: 11, weight: 'bold' as const },
          usePointStyle: true,
        },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            return `${context.dataset.label}: ${formatReferralTrendValue(Number(context.raw) || 0, trendMetric)}`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      x: {
        grid: { color: '#E6E4EF' },
        ticks: {
          autoSkip: true,
          color: '#64748B',
          maxRotation: 0,
          font: { size: 11, weight: 'bold' as const },
        },
      },
      y: {
        beginAtZero: true,
        grid: { color: '#E6E4EF' },
        title: {
          color: '#64748B',
          display: true,
          font: { size: 11, weight: 'bold' as const },
          text: metricLabel,
        },
        ticks: {
          color: '#64748B',
          callback(value: string | number) {
            return isReferralMoneyMetric(trendMetric) ? money(Number(value)) : number(Number(value));
          },
          precision: isReferralMoneyMetric(trendMetric) ? undefined : 0,
          font: { size: 11, weight: 'bold' as const },
        },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase text-brand-primary">Referral Trend</p>
          <h3 className="mt-1 text-lg font-black text-brand-blackberry">{metricLabel} by month</h3>
        </div>
        {trendTotal > 0 ? (
          <div className="flex flex-col gap-1 w-full max-w-[200px] shrink-0">
            <p className="text-[10px] font-black uppercase text-slate-400 leading-none mb-1">Clinical vs Non-Clinical</p>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div 
                className="h-full bg-[#003399] transition-all duration-300" 
                style={{ width: `${clinicalPercent}%` }}
                title={`Clinical: ${formatPercent(clinicalPercent)}`}
              />
              <div 
                className="h-full bg-[#49A078] transition-all duration-300" 
                style={{ width: `${nonClinicalPercent}%` }}
                title={`Non-Clinical: ${formatPercent(nonClinicalPercent)}`}
              />
            </div>
            <div className="flex justify-between items-center text-[10px] font-black mt-1">
              <span className="flex items-center gap-1 text-brand-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-[#003399]" />
                Clinical: {formatPercent(clinicalPercent)}
              </span>
              <span className="flex items-center gap-1 text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-[#49A078]" />
                Non-Clinical: {formatPercent(nonClinicalPercent)}
              </span>
            </div>
          </div>
        ) : null}
      </div>
      {chartRows.length && datasetOptions.length ? (
        <div className="mt-4 h-[340px]">
          <Chart type="line" data={data} options={options} />
        </div>
      ) : (
        <div className="mt-4"><SmallEmpty label="No referral trend data for this filter." /></div>
      )}
    </article>
  );
}

function ReferralPricePerSessionCards({ stats }: { stats: ReferralPricePerSessionStats }) {
  return (
    <article className="surface-panel p-4 flex flex-col h-full">
      <p className="text-xs font-black uppercase text-brand-primary">Price Per Session</p>
      <h3 className="mt-1 text-lg font-black text-brand-blackberry">First-visit averages</h3>
      <div className="mt-4 flex flex-col gap-3 flex-1">
        <ReferralPricePerSessionCard label="Avg price/session - All" value={stats.all} tone="primary" />
        <ReferralPricePerSessionCard label="Avg price/session - Clinical" value={stats.clinical} tone="green" />
        <ReferralPricePerSessionCard label="Avg price/session - Non-Clinical" value={stats.nonClinical} tone="sky" />
      </div>
    </article>
  );
}

function ReferralPricePerSessionCard({ label, tone, value }: { label: string; tone: 'green' | 'primary' | 'sky'; value: number }) {
  const toneClass = tone === 'primary'
    ? 'border-brand-primary/20 bg-brand-primary/5 text-brand-primary'
    : tone === 'green'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : 'border-sky-200 bg-sky-50 text-sky-700';

  return (
    <div className={`rounded-lg border px-4 py-3 flex-1 flex flex-col justify-center ${toneClass}`}>
      <p className="text-[11px] font-black uppercase text-slate-500 leading-none">{label}</p>
      <p className="mt-2 text-2xl font-black leading-none">{money(value)}</p>
    </div>
  );
}

function Toolbar({ children, title = 'Filter', className, showTitle = true }: { children: React.ReactNode; title?: string; className?: string; showTitle?: boolean }) {
  return (
    <section className="surface-panel p-4">
      {showTitle && <div className="mb-3 text-xs font-black uppercase text-brand-primary">{title}</div>}
      <div className={className || "grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-end"}>{children}</div>
    </section>
  );
}

function SearchField({ onChange, value }: { onChange: (value: string) => void; value: string }) {
  return (
    <label className="field-label min-w-[240px]">
      Search
      <span className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input className="field pl-10" onChange={event => onChange(event.target.value)} placeholder="Search records" type="search" value={value} />
      </span>
    </label>
  );
}

function Select({ label, onChange, options, value }: { label: string; onChange: (value: string) => void; options: string[]; value: string }) {
  return (
    <label className="field-label min-w-[168px]">
      {label}
      <select className="field" onChange={event => onChange(event.target.value)} value={value}>
        {options.map(option => <option key={option} value={option}>{titleCase(option)}</option>)}
      </select>
    </label>
  );
}

function FormPanel({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <section className="surface-panel p-4">
      <h3 className="mb-4 text-lg font-black">{title}</h3>
      {children}
    </section>
  );
}

function TextInput({
  label,
  max,
  min,
  step,
  name,
  placeholder,
  required,
  type = 'text',
  defaultValue,
}: {
  label: string;
  max?: string;
  min?: string;
  step?: string;
  name: string;
  placeholder?: string;
  required?: boolean;
  type?: string;
  defaultValue?: string | number;
}) {
  return (
    <label className="field-label min-w-0">
      {label}
      <input 
        className="field min-w-0" 
        max={max} 
        min={min} 
        step={step}
        name={name} 
        placeholder={placeholder} 
        required={required} 
        type={type} 
        defaultValue={defaultValue}
      />
    </label>
  );
}

function TextArea({ 
  label, 
  name, 
  wide,
  defaultValue,
}: { 
  label: string; 
  name: string; 
  wide?: boolean;
  defaultValue?: string;
}) {
  return (
    <label className={`field-label ${wide ? 'md:col-span-2' : ''}`}>
      {label}
      <textarea 
        className="field min-h-24 py-2" 
        name={name} 
        rows={3} 
        defaultValue={defaultValue}
      />
    </label>
  );
}

function SelectInput({ 
  label, 
  name, 
  options,
  defaultValue,
}: { 
  label: string; 
  name: string; 
  options: string[]; 
  defaultValue?: string;
}) {
  return (
    <label className="field-label">
      {label}
      <select className="field" defaultValue={defaultValue || options[0]} name={name}>
        {options.map(option => <option key={option} value={option}>{titleCase(option)}</option>)}
      </select>
    </label>
  );
}

function SelectPartnerInput({ partners, required, defaultValue }: { partners: Partner[]; required?: boolean; defaultValue?: string }) {
  return (
    <label className="field-label">
      Partner
      <select className="field" defaultValue={defaultValue || ""} name="partner_id" required={required}>
        <option disabled={required} value="">{required ? 'Select partner' : 'No partner'}</option>
        {partners.map(partner => <option key={partner.id} value={partner.id}>{partner.company_name}</option>)}
      </select>
    </label>
  );
}

function SubmitRow({ label }: { label: string }) {
  return (
    <div className="md:col-span-2">
      <button className="toolbar-button-primary" type="submit">
        <CheckCircle2 className="h-4 w-4" />
        {label}
      </button>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value }: { icon: typeof Building2; label: string; value: string }) {
  return (
    <article className="surface-panel p-4 flex flex-col justify-between">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-pool/25 text-brand-primary">
          <Icon className="h-4 w-4" />
        </span>
        <p className="text-xs font-black uppercase text-slate-500 leading-snug">{label}</p>
      </div>
      <p className="mt-3 text-2xl font-black text-brand-blackberry">{value}</p>
    </article>
  );
}

function ClientProfileKpiCard({
  detail,
  icon: Icon,
  label,
  value,
}: {
  detail: string;
  icon: typeof Building2;
  label: string;
  value: string;
}) {
  return (
    <article className="surface-panel min-h-[132px] p-4">
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-pool/25 text-brand-primary">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-4 text-xs font-black uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-black text-brand-blackberry">{value}</p>
      <p className="mt-1 text-xs font-bold text-slate-500">{detail}</p>
    </article>
  );
}

function ClientProfileDistributionCard({
  items,
  maxRevenue,
  showSessions = false,
  title,
}: {
  items: ClientProfileDistribution[];
  maxRevenue: number;
  showSessions?: boolean;
  title: string;
}) {
  return (
    <section className="surface-panel p-4">
      <div className="mb-4">
        <p className="text-xs font-black uppercase text-brand-primary">Spending Mix</p>
        <h3 className="mt-1 text-lg font-black text-brand-blackberry">{title}</h3>
      </div>
      {items.length ? (
        <div className="grid gap-3">
          {items.map(item => (
            <div key={item.label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-black text-brand-blackberry">{item.label}</span>
                <span className="shrink-0 font-black text-brand-primary">{money(item.revenue)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-brand-lavender/35">
                <div
                  className="h-full rounded-full bg-brand-primary"
                  style={{ width: `${Math.max(8, (item.revenue / maxRevenue) * 100)}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between gap-3 text-[11px] font-bold text-slate-500">
                <span>{number(item.clients)} clients</span>
                <span>{showSessions ? `${number(item.sessions_sold || 0)} sessions sold` : `${money(item.average_spend)} avg`}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <SmallEmpty label="No spending data for this view." />
      )}
    </section>
  );
}

function ClientProfilePieChart({ rows, title }: { rows: ClientProfileDistribution[]; title: string }) {
  const chartRows = rows.filter(row => row.revenue > 0);
  const total = chartRows.reduce((sum, row) => sum + row.revenue, 0);
  const palette = ['#003399', '#3BB5FF', '#9079D6', '#DABFFF', '#2970FF', '#BFBFBF'];

  const data = {
    labels: chartRows.map(row => row.label),
    datasets: [{
      data: chartRows.map(row => row.revenue),
      backgroundColor: chartRows.map((_, index) => palette[index % palette.length]),
      borderColor: '#FFFFFF',
      borderWidth: 2,
      hoverOffset: 6,
    }],
  };

  const options = {
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          boxHeight: 10,
          boxWidth: 10,
          color: '#2C2A4A',
          font: { size: 11, weight: 'bold' as const },
          usePointStyle: true,
        },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            const value = Number(context.raw) || 0;
            const row = chartRows[context.dataIndex];
            return `${context.label}: ${money(value)} / ${number(row?.clients || 0)} clients / ${money(row?.average_spend || 0)} avg (${formatPercent(safePercent(value, total))})`;
          },
        },
      },
    },
    responsive: true,
  };

  return (
    <article className="surface-panel p-4">
      <h3 className="text-xs font-black uppercase text-brand-primary">{title}</h3>
      {chartRows.length ? (
        <div className="mt-3 h-[260px]">
          <Chart type="pie" data={data} options={options} />
        </div>
      ) : (
        <SmallEmpty label="No spending data for this view." />
      )}
    </article>
  );
}

function ClientAcquisitionLineChart({ rows }: { rows: ClientAcquisitionTrendPoint[] }) {
  const chartRows = rows.filter(row => row.new_customers > 0);
  const years = [...new Set(chartRows.map(row => row.year))].sort((a, b) => a - b);
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const palette = ['#003399', '#3BB5FF', '#9079D6', '#DABFFF', '#2970FF', '#BFBFBF'];
  const valuesByYearMonth = new Map(chartRows.map(row => [`${row.year}-${row.month}`, row.new_customers]));

  const data = {
    labels: monthLabels,
    datasets: years.map((year, index) => ({
      label: String(year),
      data: monthLabels.map((_, monthIndex) => valuesByYearMonth.get(`${year}-${monthIndex + 1}`) || 0),
      borderColor: palette[index % palette.length],
      backgroundColor: palette[index % palette.length],
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 5,
      tension: 0.32,
    })),
  };

  const options = {
    interaction: {
      intersect: false,
      mode: 'index' as const,
    },
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          boxHeight: 10,
          boxWidth: 10,
          color: '#2C2A4A',
          font: { size: 11, weight: 'bold' as const },
          usePointStyle: true,
        },
        position: 'bottom' as const,
      },
      tooltip: {
        callbacks: {
          label(context: any) {
            return `${context.dataset.label}: ${number(Number(context.raw) || 0)} new customers`;
          },
        },
      },
    },
    responsive: true,
    scales: {
      x: {
        grid: { color: '#E6E4EF' },
        ticks: {
          color: '#64748B',
          font: { size: 11, weight: 'bold' as const },
        },
      },
      y: {
        beginAtZero: true,
        grid: { color: '#E6E4EF' },
        ticks: {
          color: '#64748B',
          precision: 0,
          stepSize: 1,
          font: { size: 11, weight: 'bold' as const },
        },
      },
    },
  };

  return (
    <article className="surface-panel p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase text-brand-primary">Acquisition Trend</p>
          <h3 className="mt-1 text-lg font-black text-brand-blackberry">New customers acquired by month</h3>
        </div>
        {years.length ? (
          <p className="text-xs font-black uppercase text-slate-400">{years[0]}-{years[years.length - 1]}</p>
        ) : null}
      </div>
      {chartRows.length ? (
        <div className="mt-4 h-[320px]">
          <Chart type="line" data={data} options={options} />
        </div>
      ) : (
        <div className="mt-4">
          <SmallEmpty label="No acquisition trend data for this location view." />
        </div>
      )}
    </article>
  );
}

function ClientProfileServiceLengthCard({
  items,
  maxClients,
}: {
  items: ClientProfileServiceLengthDistribution[];
  maxClients: number;
}) {
  return (
    <section className="surface-panel p-4">
      <div className="mb-4">
        <p className="text-xs font-black uppercase text-brand-primary">Service Pattern</p>
        <h3 className="mt-1 text-lg font-black text-brand-blackberry">Service length distribution</h3>
      </div>
      {items.length ? (
        <div className="grid gap-3">
          {items.map(item => (
            <div key={item.label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-black text-brand-blackberry">{item.label}</span>
                <span className="shrink-0 font-black text-brand-primary">{number(item.clients)} clients</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-brand-lavender/35">
                <div
                  className="h-full rounded-full bg-brand-primary"
                  style={{ width: `${Math.max(8, (item.clients / maxClients) * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] font-bold text-slate-500">{money(item.average_spend)} avg lifetime spend</p>
            </div>
          ))}
        </div>
      ) : (
        <SmallEmpty label="No service length data for this view." />
      )}
    </section>
  );
}

function ClientRankedList({
  clients,
  empty,
  onSelect,
  selectedClientId,
  title,
}: {
  clients: ClientProfileRow[];
  empty: string;
  onSelect: (patientId: string) => void;
  selectedClientId: string;
  title: string;
}) {
  return (
    <section className="surface-panel p-4">
      <div className="mb-3">
        <p className="text-xs font-black uppercase text-brand-primary">Insight</p>
        <h3 className="mt-1 text-lg font-black text-brand-blackberry">{title}</h3>
      </div>
      {clients.length ? (
        <div className="grid gap-2">
          {clients.slice(0, 5).map((client, index) => (
            <button
              className={`grid grid-cols-[auto_1fr_auto] items-center gap-3 w-full rounded-lg border bg-white p-3 text-left transition hover:border-brand-primary/60 ${
                selectedClientId === client.patient_id ? 'border-brand-primary shadow-card' : 'border-brand-border'
              }`}
              key={client.patient_id}
              onClick={() => onSelect(client.patient_id)}
              type="button"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-pool/25 text-xs font-black text-brand-primary">
                {index + 1}
              </span>
              <div className="min-w-0 flex flex-col">
                <span className="block truncate text-sm font-black text-brand-blackberry">{client.full_name}</span>
                <span className="block text-xs font-bold text-slate-500 truncate" title={`${client.phone_number || 'No phone'} / ${number(client.arrived_visits)} arrived visits / ${client.top_package || 'No package'}`}>
                  {client.phone_number || 'No phone'} • {number(client.arrived_visits)} visits • {client.top_package || 'No package'}
                </span>
              </div>
              <span className="text-right text-sm font-black text-brand-primary shrink-0 min-w-[70px]">
                {money(client.lifetime_spending)}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <SmallEmpty label={empty} />
      )}
    </section>
  );
}

function ClientProfileModal({
  client,
  loading,
  onClose,
}: {
  client: ClientProfileDetail | ClientProfileRow | null;
  loading: boolean;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-blackberry/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-lg border border-brand-border bg-white shadow-2xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-brand-border bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase text-brand-primary">Client Profile</p>
            <h3 className="truncate text-lg font-black text-brand-blackberry">{client?.full_name || 'Loading client profile'}</h3>
          </div>
          <button
            aria-label="Close client profile"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-brand-border text-slate-500 transition hover:border-brand-primary hover:text-brand-primary"
            onClick={onClose}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">
          {loading && !client ? (
            <div className="surface-panel min-h-[180px] animate-pulse p-4 text-sm font-bold text-slate-500">Loading client profile...</div>
          ) : (
            <ClientProfileDetailPanel client={client} />
          )}
        </div>
      </div>
    </div>
  );
}

function ClientProfileDetailPanel({ client }: { client: ClientProfileDetail | ClientProfileRow | null }) {
  if (!client) {
    return (
      <section className="surface-panel p-4">
        <SmallEmpty label="Select a client to review their profile." />
      </section>
    );
  }

  const detail = client as ClientProfileDetail;
  const packageMix = detail.package_mix || [];
  const recentAppointments = detail.recent_appointments || [];
  const recentInvoiceItems = detail.recent_invoice_items || [];

  return (
    <section className="surface-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-black uppercase text-brand-primary">Client Profile</p>
          <h3 className="mt-1 truncate text-xl font-black text-brand-blackberry">{client.full_name}</h3>
          <p className="mt-1 text-xs font-bold text-slate-500">{client.patient_code} / {client.gender || 'Gender not set'} / {client.age_group}</p>
        </div>
        <Status value={client.status} />
      </div>

      {client.insight_badges.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {client.insight_badges.map(badge => (
            <span className="status-pill bg-brand-lavender/35 text-brand-primary" key={badge}>{badge}</span>
          ))}
        </div>
      ) : null}

      <dl className="mt-5 grid grid-cols-2 gap-3">
        <ClientProfileFact label="Acquired" value={displayDate(client.patient_acquired_at)} />
        <ClientProfileFact label="PhoneNumber" value={client.phone_number || '-'} />
        <ClientProfileFact label="Latest visit" value={displayDate(client.latest_visit)} />
        <ClientProfileFact label="Service length" value={formatServiceLength(client.service_days, client.arrived_visits)} />
        <ClientProfileFact label="Arrived visits" value={number(client.arrived_visits)} />
        <ClientProfileFact label="Lifetime spend" value={money(client.lifetime_spending)} />
        <ClientProfileFact label="Avg / visit" value={money(client.average_spend_per_arrived_visit)} />
      </dl>

      <div className="mt-5 grid gap-4">
        <ClientProfileMiniSection title="Package mix">
          {packageMix.length ? packageMix.slice(0, 4).map(item => (
            <div className="rounded-lg border border-brand-border bg-brand-surface p-3" key={item.label}>
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-black text-brand-blackberry">{item.label}</p>
                <p className="shrink-0 text-sm font-black text-brand-primary">{money(item.revenue)}</p>
              </div>
              <p className="mt-1 text-xs font-bold text-slate-500">{number(item.sessions_sold)} sessions sold / {number(item.items)} invoice items</p>
            </div>
          )) : <SmallEmpty label="No package history yet." />}
        </ClientProfileMiniSection>

        <ClientProfileMiniSection title="Recent arrived appointments">
          {recentAppointments.length ? recentAppointments.slice(0, 5).map(appointment => (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-brand-border bg-white px-3 py-2" key={appointment.id}>
              <span className="text-sm font-bold text-brand-blackberry">{displayDate(appointment.scheduled_at)}</span>
              <span className="text-xs font-black uppercase text-slate-500">{appointment.status || 'arrived'}</span>
            </div>
          )) : <SmallEmpty label="No arrived appointments recorded." />}
        </ClientProfileMiniSection>

        <ClientProfileMiniSection title="Recent invoices and packages">
          {recentInvoiceItems.length ? recentInvoiceItems.slice(0, 5).map((item, index) => (
            <div className="rounded-lg border border-brand-border bg-white px-3 py-2" key={`${item.invoice_number}-${index}`}>
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-black text-brand-blackberry">{item.item_name}</p>
                <p className="shrink-0 text-sm font-black text-brand-primary">{money(item.revenue)}</p>
              </div>
              <p className="mt-1 text-xs font-bold text-slate-500">{displayDate(item.invoice_date)} / {item.package_type || 'Unassigned package'}</p>
            </div>
          )) : <SmallEmpty label="No invoice items recorded." />}
        </ClientProfileMiniSection>
      </div>
    </section>
  );
}

function ClientProfileMiniSection({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div>
      <p className="mb-2 text-xs font-black uppercase text-slate-500">{title}</p>
      <div className="grid gap-2">{children}</div>
    </div>
  );
}

function ClientProfileFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-brand-border bg-white p-3">
      <dt className="text-[11px] font-black uppercase text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm font-black text-brand-blackberry">{value}</dd>
    </div>
  );
}

function RecordTable({
  empty,
  headers,
  rows,
  maxHeight,
}: {
  empty: string;
  headers: (string | React.ReactNode)[];
  rows: React.ReactNode[][];
  maxHeight?: string;
}) {
  return (
    <section
      className="surface-panel overflow-hidden flex flex-col"
      style={maxHeight ? { maxHeight } : undefined}
    >
      {rows.length === 0 ? (
        <div className="p-4"><SmallEmpty label={empty} /></div>
      ) : (
        <div className="overflow-x-auto overflow-y-auto flex-1 scrollbar-thin">
          <table className="min-w-full text-left text-sm relative border-collapse">
            <thead className="sticky top-0 z-10 bg-brand-surface text-xs font-black uppercase text-slate-500 shadow-[inset_0_-1px_0_rgba(0,0,0,0.05)]">
              <tr>
                {headers.map((header, index) => (
                  <th className="px-4 py-3 bg-brand-surface" key={index}>
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr className="border-t border-brand-border hover:bg-slate-50/35 transition" key={index}>
                  {row.map((cell, cellIndex) => (
                    <td className="px-4 py-3 align-top bg-white" key={cellIndex}>
                      {cell}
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

function SortableHeader({
  label,
  sortKey,
  currentSort,
  onSort
}: {
  label: string;
  sortKey: string;
  currentSort: { key: string; direction: 'asc' | 'desc' } | null;
  onSort: (key: string) => void;
}) {
  const isActive = currentSort?.key === sortKey;
  return (
    <button
      className={`flex items-center gap-1.5 uppercase font-black text-xs hover:text-brand-blackberry transition ${isActive ? 'text-brand-primary' : 'text-slate-500'}`}
      onClick={() => onSort(sortKey)}
      type="button"
    >
      {label}
      {isActive ? (
        currentSort.direction === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-50" />
      )}
    </button>
  );
}

function ResourceState({ children, error, loading }: { children: React.ReactNode; error: DashboardApiError | null; loading: boolean }) {
  if (loading) return <div className="surface-panel min-h-[180px] animate-pulse p-4 text-sm font-bold text-slate-500">Loading live CRM data...</div>;
  if (error) return <ApiState error={error} />;
  return <>{children}</>;
}

function ApiState({ error }: { error: DashboardApiError }) {
  const label = error.status === 401
    ? 'Live CRM data stays protected while this UI preview is open without sign-in.'
    : error.message;
  return <div className="surface-panel p-4 text-sm font-bold text-slate-600">{label}</div>;
}

function SmallEmpty({ label }: { label: string }) {
  return <p className="rounded-lg border border-dashed border-brand-border bg-brand-surface p-3 text-sm font-bold text-slate-500">{label}</p>;
}

function OverviewList({
  empty,
  items,
  title,
}: {
  empty: string;
  items: Array<{ id: string; label: string; meta?: string }>;
  title: string;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-black uppercase text-slate-500">{title}</p>
      {items.length ? (
        <div className="grid gap-2">
          {items.map(item => (
            <div key={item.id} className="rounded-lg border border-brand-border bg-white px-3 py-2">
              <p className="text-sm font-black text-brand-blackberry">{item.label}</p>
              {item.meta && <p className="mt-0.5 text-xs font-semibold text-slate-500">{item.meta}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-brand-border bg-brand-surface px-3 py-2 text-xs font-bold text-slate-500">{empty}</p>
      )}
    </div>
  );
}

function titleCase(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

function normalizePartnerCategoryLabel(value: string | null | undefined) {
  if (value === 'Physicians') return 'Clinical';
  if (value === 'Organizations') return 'Non-clinical';
  return value || 'Clinical';
}

function normalizePartnerStageLabel(value: string | null | undefined) {
  return normalizePartnerStage(value);
}

function money(value: number) {
  return new Intl.NumberFormat('en-MY', {
    currency: 'MYR',
    maximumFractionDigits: 0,
    style: 'currency',
  }).format(value || 0).replace(/^MYR\s?/, 'RM ');
}

function number(value: number, digits = 0) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value || 0);
}

function safePercent(value: number, total: number) {
  if (!total) return 0;
  return (value / total) * 100;
}

function formatPercent(value: number) {
  return `${number(value, 1)}%`;
}

function displayDate(value: string | null) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function formatDaysSince(days: number | null) {
  if (days === null) return 'No arrived visit';
  if (days === 0) return 'Today';
  return `${number(days)} days ago`;
}

function formatServiceLength(days: number, visits?: number) {
  if (!visits) return 'No arrived visits';
  if (visits === 1) return '1 visit only';
  if (days < 30) return `${number(days)} days`;
  return `${number(days / 30.44, 1)} months`;
}

function formObject(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
}

function Strong({ children }: { children: React.ReactNode }) {
  return <span className="font-black text-brand-blackberry">{children}</span>;
}

function ActionError({ message }: { message: string }) {
  if (!message) return null;
  return <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{message}</p>;
}

function IconButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button aria-label={label} className="toolbar-button min-h-8 px-2" onClick={onClick} title={label} type="button">
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

function Status({ value }: { value: string }) {
  const className = value === 'done' || value === 'active' || value === 'active_referrer' || value === 'completed'
    ? 'bg-emerald-50 text-emerald-700'
    : value === 'critical' || value === 'inactive' || value === 'cancelled'
      ? 'bg-red-50 text-red-700'
      : 'bg-brand-lavender/35 text-brand-primary';
  return <span className={`status-pill ${className}`}>{titleCase(value)}</span>;
}

