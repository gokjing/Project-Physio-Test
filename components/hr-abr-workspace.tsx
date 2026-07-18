'use client';

import { useMemo, useState } from 'react';
import { Users, ClipboardList, TrendingUp, Building2 } from 'lucide-react';
import { AuthUser } from '../types/auth';
import { ClinicLocation } from '../types/clinics';
import { Employee } from '../types/hr';
import { TherapistPerformanceRow } from '../types/analytics';
import { useResource } from './dashboard-api';
import { CustomSelect } from './custom-select';
import DateRangePicker, { DateRangePreset, getDateRange } from './date-range-picker';

const ABR_PER_SESSION = 5; // 5 RM per session
const MAIN_CLINIC = {
  id: 'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
  name: 'Prime Motion Ipoh',
};

function formatRM(value: number) {
  return new Intl.NumberFormat('en-MY', {
    currency: 'MYR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
    style: 'currency',
  }).format(value || 0).replace(/^MYR\s?/, 'RM ');
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function getMonthDateRange(monthStr: string) {
  const [yearStr, monthStrPart] = monthStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStrPart, 10) - 1; // 0-indexed month
  
  const fromDate = new Date(year, month, 1);
  const toDate = new Date(year, month + 1, 0); // Last day of month
  
  const formatDate = (date: Date) => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  return {
    from: formatDate(fromDate),
    to: formatDate(toDate),
  };
}

export default function HrAbrWorkspace() {
  const session = useResource<{ user: AuthUser }>('/api/auth/me');
  const locations = useResource<{ locations: ClinicLocation[] }>('/api/clinics/locations?light=true');
  const employees = useResource<Employee[]>('/api/hr/employees');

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

  const isSuperAdmin = session.data?.user.role === 'super_admin';
  const [locationId, setLocationId] = useState(() => {
    return isSuperAdmin ? 'all' : session.data?.user.location_id || 'all';
  });

  const visibleLocations = useMemo(() => {
    const apiLocations = locations.data?.locations || [];
    if (isSuperAdmin) {
      return [{ id: 'all', name: 'All Locations' }, ...apiLocations];
    }
    const userLoc = apiLocations.find(loc => loc.id === session.data?.user.location_id);
    return userLoc ? [userLoc] : [];
  }, [locations.data?.locations, isSuperAdmin, session.data?.user.location_id]);

  const locationOptions = useMemo(() => {
    return visibleLocations.map(loc => ({ label: loc.name, value: loc.id }));
  }, [visibleLocations]);

  const dateRange = useMemo(() => {
    if (dateRangePreset === 'custom') {
      return { from: customFrom, to: customTo };
    }
    return getDateRange(dateRangePreset, todayVal);
  }, [dateRangePreset, customFrom, customTo, todayVal]);

  const path = useMemo(() => {
    const params = new URLSearchParams({
      from: dateRange.from,
      to: dateRange.to,
    });
    
    // Non-super admin can only query their own location
    const finalLocationId = isSuperAdmin ? locationId : session.data?.user.location_id || 'all';
    params.set('location_id', finalLocationId);

    return `/api/analytics/therapist-performance?${params.toString()}`;
  }, [dateRange, locationId, isSuperAdmin, session.data?.user.location_id]);

  const performance = useResource<TherapistPerformanceRow[]>(path);

  const tableData = useMemo(() => {
    if (!performance.data) return [];
    
    return performance.data.map(row => {
      // Find matching employee details to resolve branch/location
      const emp = (employees.data || []).find(e => 
        (row.therapist_id && e.id === row.therapist_id) || 
        (e.full_name.trim().toLowerCase() === row.therapist_name.trim().toLowerCase())
      );
      
      let locName = 'Unassigned';
      if (emp) {
        const loc = (locations.data?.locations || []).find(l => l.id === emp.location_id);
        if (loc) {
          locName = loc.name;
        } else if (emp.location_id === MAIN_CLINIC.id) {
          locName = MAIN_CLINIC.name;
        }
      } else {
        // Fallback to active location if it is not "all"
        if (locationId && locationId !== 'all') {
          const loc = (locations.data?.locations || []).find(l => l.id === locationId);
          if (loc) {
            locName = loc.name;
          } else if (locationId === MAIN_CLINIC.id) {
            locName = MAIN_CLINIC.name;
          }
        }
      }
      
      const sessions = row.completed_sessions;
      const abr = sessions * ABR_PER_SESSION;
      
      return {
        name: row.therapist_name,
        location: locName,
        sessions,
        abr,
      };
    });
  }, [performance.data, employees.data, locations.data, locationId]);

  const totals = useMemo(() => {
    const activeTherapists = tableData.filter(row => row.sessions > 0).length;
    const totalSessions = tableData.reduce((sum, row) => sum + row.sessions, 0);
    const totalAbr = totalSessions * ABR_PER_SESSION;
    
    return {
      therapists: activeTherapists,
      sessions: totalSessions,
      abr: totalAbr,
    };
  }, [tableData]);

  return (
    <div className="grid gap-4">
      {/* Filters */}
      <section className="surface-panel p-4">
        <div className="mb-3 text-xs font-black uppercase text-brand-primary">Filter</div>
        <div className="grid gap-3 md:grid-cols-2">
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
            label="Clinic location"
            value={locationId}
            onChange={setLocationId}
            options={locationOptions}
            icon={Building2}
          />
        </div>
      </section>

      {/* Cards */}
      <section className="grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={Users} label="Therapists" value={totals.therapists} />
        <SummaryCard icon={ClipboardList} label="Sessions Delivered" tone="blue" value={totals.sessions} />
        <SummaryCard icon={TrendingUp} label="Total ABR" tone="green" value={totals.abr} isCurrency />
      </section>

      {/* Breakdown Table */}
      <section className="surface-panel min-w-0 overflow-hidden">
        <div className="border-b border-brand-border p-4">
          <h2 className="text-lg font-black text-brand-blackberry">ABR Breakdown by Therapist</h2>
          <p className="text-sm font-bold text-slate-500">{tableData.length} practitioners</p>
        </div>
        
        {performance.loading || employees.loading || locations.loading ? (
          <Notice label="Loading ABR calculations..." loading />
        ) : performance.error ? (
          <Notice label={performance.error.message} />
        ) : tableData.length === 0 ? (
          <Notice label="No sessions delivered in this period." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left">
              <thead className="bg-brand-lavender/20 text-xs font-black uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Therapist Name</th>
                  <th className="px-4 py-3">Branch / Location</th>
                  <th className="px-4 py-3">Sessions Delivered</th>
                  <th className="px-4 py-3">Total ABR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border text-sm font-semibold text-brand-blackberry">
                {tableData.map((row, index) => (
                  <tr className="align-top hover:bg-brand-surface/70" key={index}>
                    <td className="whitespace-nowrap px-4 py-3 font-black">{row.name}</td>
                    <td className="px-4 py-3 text-slate-600 font-semibold">{row.location}</td>
                    <td className="whitespace-nowrap px-4 py-3">{formatNumber(row.sessions)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-black text-brand-primary">{formatRM(row.abr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  tone = 'default',
  value,
  isCurrency = false,
}: {
  icon: any;
  label: string;
  tone?: 'default' | 'green' | 'amber' | 'blue' | 'red';
  value: number;
  isCurrency?: boolean;
}) {
  const toneClass = {
    default: 'bg-brand-pool/25 text-brand-primary',
    green: 'bg-clinic-green/10 text-clinic-green',
    amber: 'bg-clinic-amber/10 text-clinic-amber',
    blue: 'bg-brand-lavender/35 text-brand-primary',
    red: 'bg-clinic-red/10 text-clinic-red',
  }[tone];

  const formattedValue = isCurrency ? formatRM(value) : formatNumber(value);

  return (
    <article className="surface-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-black text-brand-blackberry">{formattedValue}</p>
        </div>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${toneClass}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </article>
  );
}

function Notice({ label, loading = false }: { label: string; loading?: boolean }) {
  return <div className={`p-4 text-sm font-bold text-slate-600 ${loading ? 'min-h-24 animate-pulse' : ''}`}>{label}</div>;
}
