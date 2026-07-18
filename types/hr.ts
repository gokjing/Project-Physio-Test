export const EMPLOYEE_STATUSES = [
  'Probation',
  'Active',
  'Archived',
] as const;

export const EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Contractor',
] as const;

export type EmployeeStatus = typeof EMPLOYEE_STATUSES[number];
export type EmploymentType = typeof EMPLOYMENT_TYPES[number];

export type Employee = {
  address: string | null;
  created_at: string | null;
  email: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  employee_code: string;
  employee_status: EmployeeStatus;
  employment_type: EmploymentType | null;
  end_date: string | null;
  full_name: string;
  id: string;
  location_id: string;
  manager_id: string | null;
  notes: string | null;
  phone: string | null;
  position: string | null;
  start_date: string | null;
  status: 'active' | 'inactive' | string;
  updated_at: string | null;
  user_id: string | null;
  annual_leave_entitlement: number;
  cv_url: string | null;
  cv_name: string | null;
};

export type EmployeePayload = {
  address?: string | null;
  email?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  employee_code?: string | null;
  employee_status?: EmployeeStatus;
  employment_type?: EmploymentType | null;
  end_date?: string | null;
  full_name?: string;
  location_id?: string | null;
  manager_id?: string | null;
  notes?: string | null;
  phone?: string | null;
  position?: string | null;
  start_date?: string | null;
  status?: 'active' | 'inactive' | string;
  user_id?: string | null;
  annual_leave_entitlement?: number;
  cv_url?: string | null;
  cv_name?: string | null;
};

export type LeaveRequest = {
  id: string;
  employee_id: string;
  leave_type: 'Annual' | 'Medical' | 'Compassionate' | 'Unpaid';
  start_date: string;
  end_date: string;
  is_half_day: boolean;
  half_day_period: 'AM' | 'PM' | null;
  leave_days: number;
  reason: string | null;
  status: 'Pending' | 'Approved' | 'Rejected';
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
};
