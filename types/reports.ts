export type ReportOption = {
  label: string;
  value: string;
};

export type ReportLocationOption = ReportOption;

export type ReportPartnerOption = ReportOption & {
  referral_id: string | null;
};

export type ReportTherapistOption = ReportOption;

export type ReportOperationsManagerOption = ReportOption;

export type ReportFilterOptions = {
  locations: ReportLocationOption[];
  operations_managers?: ReportOperationsManagerOption[];
  partners?: ReportPartnerOption[];
  therapists?: ReportTherapistOption[];
};

export type ReportResponse<Row, Totals> = {
  generated_at: string;
  rows: Row[];
  totals: Totals;
  filter_options: ReportFilterOptions;
};

export type OmCommissionReportRow = {
  partner_id: string;
  partner_name: string;
  referral_id: string | null;
  total_first_visit_revenue: number;
  total_first_visit_sessions: number;
  commissions: number;
};

export type CommissionReportTotals = {
  total_first_visit_revenue: number;
  total_first_visit_sessions: number;
  total_commissions: number;
};

export type PartnerCommissionReportRow = {
  patient_id: string;
  client_name: string;
  client_id: string;
  partner_id: string;
  first_visit_revenue: number;
  first_visit_sessions: number;
  commissions: number;
};

export type TherapistAbrReportRow = {
  appointment_id: string;
  patient_id: string;
  client: string;
  appointment_date: string;
  abr: number;
};

export type TherapistAbrReportTotals = {
  sessions: number;
  total_abr: number;
};
