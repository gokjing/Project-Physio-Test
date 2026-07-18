export type ClinicGranularity = 'day' | 'week' | 'month';

export interface ClinicDateRange {
  from: string;
  to: string;
}

export interface ClinicLocation {
  id: string;
  name: string;
  address: string | null;
  timezone: string | null;
}

export interface ClinicStatusTotals {
  bookings: number;
  completed: number;
  cancelled: number;
  no_show: number;
}

export interface ClinicLocationSummary extends ClinicLocation, ClinicStatusTotals {
  therapist_count: number;
  capacity_slots: number;
  available_slots: number;
  booking_pressure_rate: number;
  completed_utilization_rate: number;
}

export interface ClinicNetworkOverview {
  date_range: ClinicDateRange;
  locations: ClinicLocationSummary[];
}

export interface ClinicBookingPoint extends ClinicStatusTotals {
  period_start: string;
  label: string;
}

export interface ClinicBookings {
  date_range: ClinicDateRange;
  granularity: ClinicGranularity;
  location: ClinicLocation;
  totals: ClinicStatusTotals;
  trend: ClinicBookingPoint[];
}

export interface ClinicTherapistUtilization extends ClinicStatusTotals {
  therapist_id: string | null;
  therapist_name: string;
  slots_per_day: number;
  capacity_slots: number;
  available_slots: number;
  booking_pressure_rate: number;
  completed_utilization_rate: number;
}

export interface ClinicUtilization {
  date_range: ClinicDateRange;
  location: ClinicLocation;
  clinic: ClinicLocationSummary;
  therapists: ClinicTherapistUtilization[];
}

export type BacklogLevel = 'low' | 'medium' | 'high';

export interface BacklogTherapistDelivery {
  therapist_id: string | null;
  therapist_name: string;
  role: string | null;
  completed_sessions: number;
  last_session_date: string | null;
}

export interface BacklogPatient {
  id: string;
  patient_code: string;
  name: string;
  location_id: string;
  location_name: string;
  authorized_sessions: number;
  completed_sessions: number;
  remaining_sessions: number;
  last_session_date: string | null;
  therapists: BacklogTherapistDelivery[];
}

export interface BacklogLocationSummary extends ClinicLocation {
  remaining_sessions: number;
  active_patients: number;
  average_remaining_sessions: number;
  backlog_level: BacklogLevel;
}

export interface ClinicBacklog {
  locations: BacklogLocationSummary[];
  patients: BacklogPatient[];
}

export interface OperationsPackageBacklogRow {
  appointment_date: string | null;
  business: string;
  expired: boolean;
  invoice_id_raw: string | null;
  invoice_number: string | null;
  location_id: string;
  location_name: string;
  package_name: string;
  package_usage: string | null;
  package_usage_id: string;
  patient_code: string;
  patient_full_name: string;
  practitioner: string | null;
  practitioner_position: string | null;
  purchased_at: string | null;
  service_category: string;
  sessions_available: number;
  sessions_total: number;
  sessions_used: number;
  renewal_follow_up: boolean;
}

export interface OperationsBacklogFilterOption {
  label: string;
  value: string;
}

export interface OperationsPackageBacklog {
  filter_options: {
    locations: OperationsBacklogFilterOption[];
    practitioners: OperationsBacklogFilterOption[];
    service_categories: OperationsBacklogFilterOption[];
  };
  rows: OperationsPackageBacklogRow[];
  summary: {
    clients: number;
    package_invoices: number;
    sessions_available: number;
    sessions_used: number;
  };
}

export interface OperationsChannelingPractitionerBacklog {
  active_clients: number;
  available_slots: number;
  center_assigned_backlog: number;
  is_assignment_candidate: boolean;
  latest_appointment_date: string | null;
  package_invoices: number;
  practitioner_id: string;
  practitioner_name: string;
  practitioner_position: string | null;
  therapist_earned_backlog: number;
  total_backlog: number;
}

export interface OperationsChannelingUnmatchedBacklog {
  active_clients: number;
  latest_appointment_date: string | null;
  package_invoices: number;
  practitioner: string;
  therapist_earned_backlog: number;
}

export interface OperationsChannelingBacklog {
  filter_options: {
    locations: OperationsBacklogFilterOption[];
  };
  latest_import: {
    created_at: string | null;
    file_name: string | null;
    id: string | null;
    row_count: number;
  } | null;
  location: {
    id: string;
    name: string;
  };
  practitioners: OperationsChannelingPractitionerBacklog[];
  unmatched_practitioners: OperationsChannelingUnmatchedBacklog[];
  summary: {
    active_clients: number;
    assignment_candidates: number;
    package_invoices: number;
    therapist_earned_backlog: number;
    unmatched_practitioners: number;
  };
}
