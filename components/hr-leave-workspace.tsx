'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
  Clock,
  Plus,
  Save,
  Trash2,
  X,
  Check,
  XCircle,
  AlertCircle,
  FileText,
  UserCheck,
} from 'lucide-react';
import { apiRequest, normalizeError, useResource } from './dashboard-api';
import { LeaveRequest } from '../types/hr';

type LeaveResponse = {
  requests: LeaveRequest[];
  personalSummary: {
    annual: { entitlement: number; taken: number; pending: number; remaining: number };
    medical: { taken: number; pending: number };
  } | null;
  allBalances: Array<{
    employee_id: string;
    full_name: string;
    employee_code: string;
    location_id: string;
    annual: { entitlement: number; taken: number; pending: number; remaining: number };
  }> | null;
  isManagerOrAdmin: boolean;
  employeeId: string | null;
};

// Client-side date weight calculator matching database logic
function calculateLeaveDaysPreview(startDateStr: string, endDateStr: string, isHalfDay: boolean): number {
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
    return 0;
  }

  let total = 0;
  const current = new Date(start);
  
  while (current <= end) {
    const dayOfWeek = current.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
    if (dayOfWeek === 0) {
      total += 0;
    } else if (dayOfWeek === 6) {
      total += 0.5;
    } else {
      total += isHalfDay ? 0.5 : 1.0;
    }
    current.setDate(current.getDate() + 1);
  }
  return total;
}

export default function HrLeaveWorkspace() {
  const leaveResource = useResource<LeaveResponse>('/api/hr/leave');
  const [activeTab, setActiveTab] = useState<'my-leave' | 'team-requests' | 'balances'>('my-leave');
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const data = leaveResource.data;
  const requests = data?.requests || [];
  const personalSummary = data?.personalSummary || null;
  const allBalances = data?.allBalances || [];
  const isManagerOrAdmin = data?.isManagerOrAdmin || false;
  const employeeId = data?.employeeId || null;

  // Auto-route managers/admins without linked employee profiles to the team-requests tab
  useEffect(() => {
    if (data && employeeId === null && isManagerOrAdmin && activeTab === 'my-leave') {
      setActiveTab('team-requests');
    }
  }, [data, employeeId, isManagerOrAdmin, activeTab]);

  // Filter personal requests
  const personalRequests = useMemo(() => {
    if (!employeeId) return [];
    return requests.filter(r => r.employee_id === employeeId);
  }, [requests, employeeId]);

  // Filter pending team requests
  const teamRequests = useMemo(() => {
    if (!isManagerOrAdmin) return [];
    // exclude the logged-in user's requests if desired, or show all
    return requests;
  }, [requests, isManagerOrAdmin]);

  async function handleApprove(id: string) {
    const confirmed = window.confirm('Approve this leave request?');
    if (!confirmed) return;

    setBusy(true);
    setActionMessage('');
    try {
      await apiRequest(`/api/hr/leave/${id}`, {
        body: JSON.stringify({ action: 'review', status: 'Approved' }),
        method: 'PATCH',
      });
      leaveResource.reload();
    } catch (err) {
      setActionMessage(normalizeError(err).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRejectSubmit(event: FormEvent) {
    event.preventDefault();
    if (!rejectId || !rejectionReason.trim()) return;

    setBusy(true);
    setActionMessage('');
    try {
      await apiRequest(`/api/hr/leave/${rejectId}`, {
        body: JSON.stringify({ action: 'review', status: 'Rejected', rejection_reason: rejectionReason }),
        method: 'PATCH',
      });
      setRejectId(null);
      setRejectionReason('');
      leaveResource.reload();
    } catch (err) {
      setActionMessage(normalizeError(err).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(id: string) {
    const confirmed = window.confirm('Cancel and delete this pending request?');
    if (!confirmed) return;

    setBusy(true);
    setActionMessage('');
    try {
      await apiRequest(`/api/hr/leave/${id}`, {
        body: JSON.stringify({ action: 'cancel' }),
        method: 'PATCH',
      });
      leaveResource.reload();
    } catch (err) {
      setActionMessage(normalizeError(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      {/* Tabs Header */}
      {isManagerOrAdmin && (
        <div className="border-b border-brand-border">
          <nav className="flex gap-4" aria-label="Tabs">
            <button
              onClick={() => setActiveTab('my-leave')}
              className={`pb-3 text-sm font-bold border-b-2 transition ${
                activeTab === 'my-leave'
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
              type="button"
            >
              My Leave
            </button>
            <button
              onClick={() => setActiveTab('team-requests')}
              className={`pb-3 text-sm font-bold border-b-2 transition ${
                activeTab === 'team-requests'
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
              type="button"
            >
              Team Requests ({teamRequests.filter(r => r.status === 'Pending').length})
            </button>
            <button
              onClick={() => setActiveTab('balances')}
              className={`pb-3 text-sm font-bold border-b-2 transition ${
                activeTab === 'balances'
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
              type="button"
            >
              Leave Balances
            </button>
          </nav>
        </div>
      )}

      {actionMessage && (
        <div className="rounded-lg border border-clinic-red/25 bg-clinic-red/10 p-3 text-sm font-bold text-clinic-red flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {actionMessage}
        </div>
      )}

      {/* Tab Panels */}
      {activeTab === 'my-leave' && (
        <div className="grid gap-4">
          {employeeId ? (
            <>
              {personalSummary && (
                <div className="grid gap-4">
                  <h3 className="text-sm font-black text-brand-blackberry">Annual Leave Balance</h3>
                  <section className="grid gap-3 grid-cols-1 sm:grid-cols-4">
                    <SummaryCard icon={CalendarRange} label="Entitlement" value={`${personalSummary.annual.entitlement} Days`} tone="blue" />
                    <SummaryCard icon={Check} label="Leave Taken" value={`${personalSummary.annual.taken} Days`} tone="green" />
                    <SummaryCard icon={Clock} label="Pending Approval" value={`${personalSummary.annual.pending} Days`} tone="amber" />
                    <SummaryCard icon={CalendarDays} label="Remaining Balance" value={`${personalSummary.annual.remaining} Days`} tone="indigo" />
                  </section>
                </div>
              )}

              <section className="surface-panel min-w-0 overflow-hidden mt-2">
                <div className="flex flex-col gap-2 border-b border-brand-border p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-black text-brand-blackberry">My Leave History</h2>
                    <p className="text-sm font-bold text-slate-500">{personalRequests.length} requests</p>
                  </div>
                  <button
                    className="toolbar-button-primary w-full sm:w-auto"
                    onClick={() => setRequestFormOpen(true)}
                    type="button"
                  >
                    <Plus className="h-4 w-4" />
                    Request Leave
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-[700px] w-full border-collapse text-left">
                    <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Leave Type</th>
                        <th className="px-4 py-3">Period</th>
                        <th className="px-4 py-3">Duration</th>
                        <th className="px-4 py-3">Reason</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
                      {personalRequests.length ? (
                        personalRequests.map(req => (
                          <tr className="align-top hover:bg-brand-surface/70" key={req.id}>
                            <td className="px-4 py-3 font-bold">{req.leave_type}</td>
                            <td className="px-4 py-3">
                              <div>{formatRange(req.start_date, req.end_date)}</div>
                              {req.is_half_day && (
                                <span className="inline-block mt-0.5 text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-black">
                                  Half-day ({req.half_day_period})
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-bold text-brand-primary">{req.leave_days} {Number(req.leave_days) === 1 ? 'Day' : 'Days'}</td>
                            <td className="px-4 py-3 text-slate-600 min-w-[200px] max-w-[300px] break-words">{req.reason || '-'}</td>
                            <td className="px-4 py-3">
                              <StatusBadge status={req.status} />
                              {req.status === 'Rejected' && req.rejection_reason && (
                                <div className="mt-1 text-xs text-clinic-red font-semibold">
                                  Reason: {req.rejection_reason}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {req.status === 'Pending' ? (
                                <button
                                  className="text-xs font-bold text-clinic-red hover:underline inline-flex items-center gap-1"
                                  disabled={busy}
                                  onClick={() => handleCancel(req.id)}
                                  type="button"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Cancel
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400 font-bold">-</span>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="px-4 py-6 text-sm font-bold text-slate-500" colSpan={6}>
                            No leave requests found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : (
            <div className="surface-panel p-8 text-center grid gap-2 max-w-lg mx-auto mt-6">
              <AlertCircle className="h-10 w-10 text-clinic-amber mx-auto" />
              <h3 className="text-lg font-black text-brand-blackberry">Unlinked Employee Record</h3>
              <p className="text-sm font-bold text-slate-500">
                Your user profile is not linked to any official employee record. You cannot request leave or view personal balances.
              </p>
              {isManagerOrAdmin && (
                <p className="text-xs text-brand-primary font-bold mt-2">
                  Use the "Leave Balances" or "Employee Information" tabs to link your account.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'team-requests' && isManagerOrAdmin && (
        <section className="surface-panel min-w-0 overflow-hidden">
          <div className="border-b border-brand-border p-4">
            <h2 className="text-lg font-black text-brand-blackberry">Team Leave Requests</h2>
            <p className="text-sm font-bold text-slate-500">{teamRequests.length} total requests in system</p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[850px] w-full border-collapse text-left">
              <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
                {teamRequests.length ? (
                  teamRequests.map(req => {
                    const emp = (req as any).employee;
                    return (
                      <tr className="align-top hover:bg-brand-surface/70" key={req.id}>
                        <td className="px-4 py-3">
                          <div className="font-black text-brand-primary">{emp?.full_name || 'Unknown'}</div>
                          <div className="text-xs font-bold text-slate-500">
                            Code: {emp?.employee_code || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold">{req.leave_type}</td>
                        <td className="px-4 py-3">
                          <div>{formatRange(req.start_date, req.end_date)}</div>
                          {req.is_half_day && (
                            <span className="inline-block mt-0.5 text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-black">
                              Half-day ({req.half_day_period})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-bold text-brand-primary">{req.leave_days} Days</td>
                        <td className="px-4 py-3 text-slate-600 min-w-[200px] max-w-[300px] break-words">{req.reason || '-'}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={req.status} />
                          {req.status === 'Rejected' && req.rejection_reason && (
                            <div className="mt-1 text-xs text-clinic-red font-semibold">
                              Reason: {req.rejection_reason}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {req.status === 'Pending' ? (
                            <div className="flex gap-2">
                              <button
                                className="toolbar-button border border-clinic-green/20 bg-clinic-green/10 text-clinic-green hover:bg-clinic-green/20 px-2 py-1 h-7 text-xs font-bold"
                                disabled={busy}
                                onClick={() => handleApprove(req.id)}
                                type="button"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                className="toolbar-button border border-clinic-red/20 bg-clinic-red/10 text-clinic-red hover:bg-clinic-red/20 px-2 py-1 h-7 text-xs font-bold"
                                disabled={busy}
                                onClick={() => setRejectId(req.id)}
                                type="button"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 font-bold">Closed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td className="px-4 py-6 text-sm font-bold text-slate-500" colSpan={7}>
                      No team leave requests.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'balances' && isManagerOrAdmin && (
        <section className="surface-panel min-w-0 overflow-hidden">
          <div className="border-b border-brand-border p-4">
            <h2 className="text-lg font-black text-brand-blackberry">Employee Leave Balances</h2>
            <p className="text-sm font-bold text-slate-500">{allBalances.length} active employees</p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[800px] w-full border-collapse text-left">
              <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3 text-center bg-blue-50/50">Annual Allowed</th>
                  <th className="px-4 py-3 text-center bg-green-50/50">Annual Taken</th>
                  <th className="px-4 py-3 text-center bg-yellow-50/50">Annual Pending</th>
                  <th className="px-4 py-3 text-center bg-indigo-50/50">Annual Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
                {allBalances.length ? (
                  allBalances.map(bal => (
                    <tr className="align-top hover:bg-brand-surface/70" key={bal.employee_id}>
                      <td className="px-4 py-3">
                        <div className="font-bold">{bal.full_name}</div>
                        <div className="text-xs text-slate-500 font-bold">Code: {bal.employee_code}</div>
                      </td>
                      <td className="px-4 py-3 text-center bg-blue-50/20 font-bold">{bal.annual.entitlement} Days</td>
                      <td className="px-4 py-3 text-center bg-green-50/20 font-bold text-clinic-green">{bal.annual.taken} Days</td>
                      <td className="px-4 py-3 text-center bg-yellow-50/20 font-bold text-clinic-amber">{bal.annual.pending} Days</td>
                      <td className="px-4 py-3 text-center bg-indigo-50/20 font-black text-brand-primary">{bal.annual.remaining} Days</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="px-4 py-6 text-sm font-bold text-slate-500" colSpan={5}>
                      No employee leave balances.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Reject Reason Dialog */}
      {rejectId && (
        <div className="fixed inset-0 z-50 grid bg-brand-blackberry/40 p-4 place-items-center">
          <div className="relative w-full max-w-md bg-white p-6 rounded-lg shadow-soft">
            <h3 className="text-lg font-black text-brand-blackberry mb-3">Reject Leave Request</h3>
            <form onSubmit={handleRejectSubmit}>
              <label className="field-label mb-4">
                Rejection Reason
                <textarea
                  className="field min-h-24 normal-case py-3"
                  onChange={event => setRejectionReason(event.target.value)}
                  placeholder="Explain why the leave request is rejected..."
                  required
                  value={rejectionReason}
                />
              </label>
              <div className="flex gap-2 justify-end">
                <button
                  className="toolbar-button"
                  onClick={() => {
                    setRejectId(null);
                    setRejectionReason('');
                  }}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="toolbar-button border border-clinic-red/20 bg-clinic-red/10 text-clinic-red hover:bg-clinic-red/20"
                  disabled={busy}
                  type="submit"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Leave Drawer */}
      {requestFormOpen && (
        <LeaveRequestDrawer
          onClose={() => setRequestFormOpen(false)}
          onSaved={() => {
            setRequestFormOpen(false);
            leaveResource.reload();
          }}
          summary={personalSummary}
        />
      )}
    </div>
  );
}

function LeaveRequestDrawer({
  onClose,
  onSaved,
  summary,
}: {
  onClose: () => void;
  onSaved: () => void;
  summary: LeaveResponse['personalSummary'];
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const [leaveType, setLeaveType] = useState<'Annual' | 'Medical' | 'Compassionate' | 'Unpaid'>('Annual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayPeriod, setHalfDayPeriod] = useState<'AM' | 'PM'>('AM');
  const [reason, setReason] = useState('');

  // Calculate live days duration preview
  const durationPreview = useMemo(() => {
    return calculateLeaveDaysPreview(startDate, isHalfDay ? startDate : endDate, isHalfDay);
  }, [startDate, endDate, isHalfDay]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!startDate || (!isHalfDay && !endDate)) {
      setMessage('Please select valid start and end dates.');
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      await apiRequest('/api/hr/leave', {
        body: JSON.stringify({
          leave_type: leaveType,
          start_date: startDate,
          end_date: isHalfDay ? startDate : endDate,
          is_half_day: isHalfDay,
          half_day_period: isHalfDay ? halfDayPeriod : null,
          reason: reason || null,
        }),
        method: 'POST',
      });
      onSaved();
    } catch (err) {
      setMessage(normalizeError(err).message);
    } finally {
      setBusy(false);
    }
  }

  // Handle half day dates sync
  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (isHalfDay) setEndDate(val);
  };

  const handleHalfDayToggle = (checked: boolean) => {
    setIsHalfDay(checked);
    if (checked && startDate) {
      setEndDate(startDate);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid bg-brand-blackberry/40 p-0 sm:place-items-stretch sm:p-4">
      <button aria-label="Close leave drawer overlay" className="absolute inset-0" onClick={onClose} type="button" />
      <aside className="relative ml-auto flex h-full w-full max-w-[600px] flex-col overflow-hidden bg-white shadow-soft sm:rounded-lg">
        <div className="flex items-center justify-between gap-3 border-b border-brand-border p-4">
          <div>
            <p className="text-xs font-black uppercase text-brand-primary">HR Self Service</p>
            <h2 className="truncate text-xl font-black text-brand-blackberry">Request Leave</h2>
          </div>
          <button className="toolbar-button h-10 w-10 px-0" onClick={onClose} type="button" aria-label="Close leave drawer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form className="min-h-0 flex-1 overflow-y-auto" onSubmit={submit}>
          <div className="grid gap-5 p-4">
            <label className="field-label">
              Leave Type
              <select
                className="field normal-case"
                onChange={e => setLeaveType(e.target.value as any)}
                value={leaveType}
              >
                <option value="Annual">Annual Leave (Balance: {summary?.annual.remaining ?? 0} days)</option>
                <option value="Medical">Medical Leave</option>
                <option value="Compassionate">Compassionate Leave</option>
                <option value="Unpaid">Unpaid Leave</option>
              </select>
            </label>

            <div className="flex items-center gap-2 mt-1 py-1">
              <input
                className="h-4 w-4 rounded border-brand-border text-brand-primary focus:ring-brand-primary"
                id="is_half_day"
                type="checkbox"
                checked={isHalfDay}
                onChange={e => handleHalfDayToggle(e.target.checked)}
              />
              <label htmlFor="is_half_day" className="text-sm font-bold text-brand-blackberry cursor-pointer">
                Request Half-Day Leave
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="field-label">
                {isHalfDay ? 'Leave Date' : 'Start Date'}
                <input
                  className="field normal-case"
                  required
                  type="date"
                  value={startDate}
                  onChange={e => handleStartDateChange(e.target.value)}
                />
              </label>

              {!isHalfDay ? (
                <label className="field-label">
                  End Date
                  <input
                    className="field normal-case"
                    required
                    type="date"
                    value={endDate}
                    onChange={e => setEndDate(e.target.value)}
                  />
                </label>
              ) : (
                <label className="field-label">
                  Half-Day Session
                  <select
                    className="field normal-case"
                    value={halfDayPeriod}
                    onChange={e => setHalfDayPeriod(e.target.value as any)}
                  >
                    <option value="AM">Morning (AM)</option>
                    <option value="PM">Afternoon (PM)</option>
                  </select>
                </label>
              )}
            </div>

            {/* Live Preview Indicator */}
            {durationPreview > 0 && (
              <div className="rounded-lg border border-brand-primary/20 bg-brand-primary/5 p-3.5 text-sm font-bold text-brand-primary flex items-center justify-between">
                <span>Calculated Leave Duration:</span>
                <span className="text-base font-black">
                  {durationPreview} {durationPreview === 1 ? 'Day' : 'Days'}
                </span>
              </div>
            )}

            <label className="field-label">
              Reason / Remarks
              <textarea
                className="field min-h-24 normal-case py-3"
                placeholder="Brief description of reason for leave..."
                value={reason}
                onChange={e => setReason(e.target.value)}
              />
            </label>

            {message && (
              <p className="rounded-lg border border-clinic-red/25 bg-clinic-red/10 p-3 text-sm font-bold text-clinic-red">
                {message}
              </p>
            )}
          </div>

          <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-brand-border bg-white p-4 sm:flex-row sm:justify-end">
            <button className="toolbar-button" onClick={onClose} type="button">Cancel</button>
            <button className="toolbar-button-primary" disabled={busy} type="submit">
              <Save className="h-4 w-4" />
              {busy ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: any;
  label: string;
  value: string;
  tone: 'blue' | 'green' | 'amber' | 'indigo';
}) {
  const toneClass = {
    blue: 'bg-brand-lavender/35 text-brand-primary',
    green: 'bg-clinic-green/10 text-clinic-green',
    amber: 'bg-clinic-amber/10 text-clinic-amber',
    indigo: 'bg-brand-pool/25 text-brand-primary',
  }[tone];

  return (
    <article className="surface-panel p-4 flex justify-between items-center gap-3">
      <div>
        <p className="text-xs font-black uppercase text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-black text-brand-blackberry">{value}</p>
      </div>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${toneClass}`}>
        <Icon className="h-5 w-5" />
      </span>
    </article>
  );
}

function StatusBadge({ status }: { status: 'Pending' | 'Approved' | 'Rejected' }) {
  const badgeStyle = {
    Pending: 'bg-clinic-amber/10 text-clinic-amber',
    Approved: 'bg-clinic-green/10 text-clinic-green',
    Rejected: 'bg-clinic-red/10 text-clinic-red',
  }[status];

  return <span className={`status-pill ${badgeStyle}`}>{status}</span>;
}

function formatRange(start: string, end: string) {
  if (!start) return '-';
  const fmt = (d: string) => {
    const parts = d.split('-');
    const date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
  };

  if (start === end) return fmt(start);
  return `${fmt(start)} - ${fmt(end)}`;
}
