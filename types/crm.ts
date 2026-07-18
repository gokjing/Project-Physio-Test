import { Database } from './supabase';

export type Partner = Database['public']['Tables']['partners']['Row'];
export type PartnerInsert = Database['public']['Tables']['partners']['Insert'];
export type PartnerUpdate = Database['public']['Tables']['partners']['Update'];

export type Contact = Database['public']['Tables']['contacts']['Row'];
export type ContactInsert = Database['public']['Tables']['contacts']['Insert'];
export type ContactUpdate = Database['public']['Tables']['contacts']['Update'];

export type CrmActivity = Database['public']['Tables']['crm_activities']['Row'];
export type CrmActivityInsert = Database['public']['Tables']['crm_activities']['Insert'];
export type CrmActivityUpdate = Database['public']['Tables']['crm_activities']['Update'];

export type CrmOpportunity = Database['public']['Tables']['crm_opportunities']['Row'];
export type CrmOpportunityInsert = Database['public']['Tables']['crm_opportunities']['Insert'];
export type CrmOpportunityUpdate = Database['public']['Tables']['crm_opportunities']['Update'];

export type CrmTask = Database['public']['Tables']['crm_tasks']['Row'];
export type CrmTaskInsert = Database['public']['Tables']['crm_tasks']['Insert'];
export type CrmTaskUpdate = Database['public']['Tables']['crm_tasks']['Update'];

export type CrmNote = Database['public']['Tables']['crm_notes']['Row'];
export type CrmNoteInsert = Database['public']['Tables']['crm_notes']['Insert'];
export type CrmNoteUpdate = Database['public']['Tables']['crm_notes']['Update'];

export type CrmDocument = Database['public']['Tables']['crm_documents']['Row'];
export type CrmDocumentInsert = Database['public']['Tables']['crm_documents']['Insert'];
export type CrmDocumentUpdate = Database['public']['Tables']['crm_documents']['Update'];

export type ClientProfileStatus = 'active' | 'at_risk' | 'inactive';
export type ClientProfileProductType = 'overall' | 'service' | 'product';

export interface ClientProfileRow {
  patient_id: string;
  patient_code: string;
  phone_number: string | null;
  full_name: string;
  location_id: string;
  location_name: string;
  gender: string | null;
  age_group: string;
  patient_acquired_at: string | null;
  first_visit: string | null;
  latest_visit: string | null;
  days_since_latest_visit: number | null;
  service_days: number;
  arrived_visits: number;
  lifetime_spending: number;
  average_spend_per_arrived_visit: number;
  top_package: string | null;
  status: ClientProfileStatus;
  insight_badges: string[];
}

export interface ClientProfilePackageMix {
  label: string;
  revenue: number;
  sessions_sold: number;
  items: number;
}

export interface ClientProfileRecentAppointment {
  id: string;
  scheduled_at: string;
  status: string | null;
}

export interface ClientProfileRecentInvoiceItem {
  invoice_id: string | null;
  invoice_number: string;
  invoice_date: string | null;
  item_name: string;
  package_type: string | null;
  revenue: number;
  sessions_sold: number;
}

export interface ClientProfileDetail extends ClientProfileRow {
  package_mix: ClientProfilePackageMix[];
  recent_appointments: ClientProfileRecentAppointment[];
  recent_invoice_items: ClientProfileRecentInvoiceItem[];
}

export interface ClientProfileDistribution {
  label: string;
  revenue: number;
  clients: number;
  average_spend: number;
  sessions_sold?: number;
}

export interface ClientProfileServiceLengthDistribution {
  label: string;
  clients: number;
  average_spend: number;
}

export interface ClientAcquisitionTrendPoint {
  year: number;
  month: number;
  month_label: string;
  new_customers: number;
}

export interface ClientProfileReport {
  active_window_days: number;
  as_of: string;
  summary: {
    total_clients: number;
    active_clients: number;
    at_risk_clients: number;
    inactive_clients: number;
    lifetime_spending: number;
    average_lifetime_spend_per_client: number;
    average_service_days: number;
  };
  clients: ClientProfileRow[];
  top_spending_clients: ClientProfileRow[];
  high_value_at_risk_clients: ClientProfileRow[];
  spending_by_age_group: ClientProfileDistribution[];
  spending_by_package: ClientProfileDistribution[];
  spending_by_product_type: ClientProfileDistribution[];
  spending_by_service_category: ClientProfileDistribution[];
  new_customers_by_month: ClientAcquisitionTrendPoint[];
  service_length_distribution: ClientProfileServiceLengthDistribution[];
  selected_client: ClientProfileDetail | null;
  filter_options: {
    locations: Array<{ id: string; name: string }>;
    age_groups: string[];
    packages: string[];
    product_types: ClientProfileProductType[];
    service_categories: string[];
  };
}
