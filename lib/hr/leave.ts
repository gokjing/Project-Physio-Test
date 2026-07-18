import { createClient } from '../supabase/server';
import { NotFoundError, ValidationError } from '../api/errors';
import { AuthUser } from '../../types/auth';
import { LeaveRequest } from '../../types/hr';

/**
 * Calculates the number of leave days consumed by a date range,
 * following the specific business rule:
 * - Mon-Fri: Counts as 1.0 day (or 0.5 day if half-day)
 * - Sat: Counts as 0.5 day (always half-day since we close Sat afternoon)
 * - Sun: Counts as 0.0 day (closed)
 */
export function calculateLeaveDays(startDateStr: string, endDateStr: string, isHalfDay: boolean): number {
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
      // Sunday (closed)
      total += 0;
    } else if (dayOfWeek === 6) {
      // Saturday (half-day)
      total += 0.5;
    } else {
      // Weekdays
      total += isHalfDay ? 0.5 : 1.0;
    }
    
    current.setDate(current.getDate() + 1);
  }
  
  return total;
}

/**
 * Retrieves the leave history.
 * - Standard users only see their own requests (enforced via RLS).
 * - Managers/Admins see requests for their location scope.
 */
export async function listLeaveRequests() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('leave_requests')
    .select(`
      *,
      employee:employees (
        id,
        full_name,
        employee_code,
        location_id,
      )
    `)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Computes leave usage for a specific employee.
 */
export async function getLeaveSummary(employeeId: string) {
  const supabase = createClient();

  const { data: employee, error: empError } = await supabase
    .from('employees')
    .select('annual_leave_entitlement')
    .eq('id', employeeId)
    .single();

  if (empError || !employee) throw new NotFoundError('Employee not found.');

  const { data: requests, error: reqError } = await supabase
    .from('leave_requests')
    .select('leave_type, leave_days, status')
    .eq('employee_id', employeeId);

  if (reqError) throw reqError;

  const summary = {
    annual: {
      entitlement: Number(employee.annual_leave_entitlement),
      taken: 0,
      pending: 0,
      remaining: Number(employee.annual_leave_entitlement),
    },
    medical: {
      taken: 0,
      pending: 0,
    },
  };

  (requests || []).forEach(req => {
    const days = Number(req.leave_days);
    if (req.leave_type === 'Annual') {
      if (req.status === 'Approved') {
        summary.annual.taken += days;
      } else if (req.status === 'Pending') {
        summary.annual.pending += days;
      }
    } else if (req.leave_type === 'Medical') {
      if (req.status === 'Approved') {
        summary.medical.taken += days;
      } else if (req.status === 'Pending') {
        summary.medical.pending += days;
      }
    }
  });

  summary.annual.remaining = Math.max(0, summary.annual.entitlement - summary.annual.taken);

  return summary;
}

/**
 * Submits a new leave request.
 * Resolves the logged-in user's employee record first and validates balances.
 */
export async function createLeaveRequest(userId: string, payload: any) {
  const supabase = createClient();

  const { data: employee, error: empError } = await supabase
    .from('employees')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (empError || !employee) {
    throw new ValidationError('Your user account is not linked to any employee record. Please contact your administrator.');
  }

  const leaveDays = calculateLeaveDays(payload.start_date, payload.end_date, payload.is_half_day);
  if (leaveDays <= 0) {
    throw new ValidationError('The selected date range contains no working days.');
  }

  // Check annual balance. Medical leave no longer has an entitlement cap.
  const summary = await getLeaveSummary(employee.id);
  if (payload.leave_type === 'Annual' && leaveDays > summary.annual.remaining) {
    throw new ValidationError(`Insufficient annual leave balance. Requested: ${leaveDays} days, Remaining: ${summary.annual.remaining} days.`);
  }

  const { data, error } = await supabase
    .from('leave_requests')
    .insert({
      employee_id: employee.id,
      leave_type: payload.leave_type,
      start_date: payload.start_date,
      end_date: payload.end_date,
      is_half_day: payload.is_half_day,
      half_day_period: payload.is_half_day ? payload.half_day_period : null,
      leave_days: leaveDays,
      reason: payload.reason,
      status: 'Pending',
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Approves or Rejects a leave request (restricted to managers/admins).
 */
export async function reviewLeaveRequest(
  requestId: string,
  reviewerId: string,
  payload: { status: 'Approved' | 'Rejected'; rejection_reason?: string | null }
) {
  const supabase = createClient();

  const { data: request, error: reqError } = await supabase
    .from('leave_requests')
    .select('*')
    .eq('id', requestId)
    .single();

  if (reqError || !request) throw new NotFoundError('Leave request not found.');
  if (request.status !== 'Pending') {
    throw new ValidationError('Only pending leave requests can be reviewed.');
  }

  const { data, error } = await supabase
    .from('leave_requests')
    .update({
      status: payload.status,
      approved_by: reviewerId,
      approved_at: new Date().toISOString(),
      rejection_reason: payload.status === 'Rejected' ? payload.rejection_reason : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', requestId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Deletes/Cancels a leave request (only if status is Pending and owner matches).
 */
export async function cancelLeaveRequest(requestId: string, userId: string) {
  const supabase = createClient();

  const { data: employee, error: empError } = await supabase
    .from('employees')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (empError || !employee) throw new ValidationError('Employee record not found.');

  const { data: request, error: reqError } = await supabase
    .from('leave_requests')
    .select('*')
    .eq('id', requestId)
    .single();

  if (reqError || !request) throw new NotFoundError('Leave request not found.');
  if (request.employee_id !== employee.id) {
    throw new ValidationError('You can only cancel your own leave requests.');
  }
  if (request.status !== 'Pending') {
    throw new ValidationError('Only pending leave requests can be cancelled.');
  }

  const { error } = await supabase
    .from('leave_requests')
    .delete()
    .eq('id', requestId);

  if (error) throw error;
  return { success: true };
}

/**
 * Returns leave summaries for all active employees (Manager/Admin grid view).
 */
export async function listAllLeaveBalances() {
  const supabase = createClient();

  const { data: employees, error: empError } = await supabase
    .from('employees')
    .select('id, full_name, employee_code, location_id, annual_leave_entitlement')
    .eq('status', 'active')
    .order('full_name', { ascending: true });

  if (empError) throw empError;

  const { data: requests, error: reqError } = await supabase
    .from('leave_requests')
    .select('employee_id, leave_type, leave_days, status')
    .in('status', ['Approved', 'Pending']);

  if (reqError) throw reqError;

  return (employees || []).map(emp => {
    const annualEnt = Number(emp.annual_leave_entitlement);
    let annualTaken = 0;
    let annualPending = 0;

    (requests || []).forEach(req => {
      if (req.employee_id === emp.id) {
        const days = Number(req.leave_days);
        if (req.leave_type === 'Annual') {
          if (req.status === 'Approved') annualTaken += days;
          else if (req.status === 'Pending') annualPending += days;
        }
      }
    });

    return {
      employee_id: emp.id,
      full_name: emp.full_name,
      employee_code: emp.employee_code,
      location_id: emp.location_id,
      annual: {
        entitlement: annualEnt,
        taken: annualTaken,
        pending: annualPending,
        remaining: Math.max(0, annualEnt - annualTaken),
      },
    };
  });
}
