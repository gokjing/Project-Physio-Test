-- 043_add_leave_management.sql
-- Add user mapping and leave entitlements to employees table, and create leave_requests table.

-- Add columns to employees table
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS user_id UUID UNIQUE REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS annual_leave_entitlement NUMERIC DEFAULT 14 NOT NULL,
  ADD COLUMN IF NOT EXISTS medical_leave_entitlement NUMERIC DEFAULT 14 NOT NULL;

-- Create leave_requests table
CREATE TABLE IF NOT EXISTS public.leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL, -- 'Annual', 'Medical', 'Compassionate', 'Unpaid'
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_half_day BOOLEAN DEFAULT false NOT NULL,
  half_day_period TEXT, -- 'AM', 'PM'
  leave_days NUMERIC NOT NULL,
  reason TEXT,
  status TEXT DEFAULT 'Pending' NOT NULL, -- 'Pending', 'Approved', 'Rejected'
  approved_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT leave_requests_status_check CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  CONSTRAINT leave_requests_type_check CHECK (leave_type IN ('Annual', 'Medical', 'Compassionate', 'Unpaid')),
  CONSTRAINT leave_requests_half_day_period_check CHECK (half_day_period IS NULL OR half_day_period IN ('AM', 'PM')),
  CONSTRAINT leave_requests_valid_dates CHECK (end_date >= start_date)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_leave_requests_employee ON public.leave_requests(employee_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON public.leave_requests(status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_dates ON public.leave_requests(start_date, end_date);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION set_leave_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_leave_requests_updated_at ON public.leave_requests;
CREATE TRIGGER trg_leave_requests_updated_at
BEFORE UPDATE ON public.leave_requests
FOR EACH ROW EXECUTE FUNCTION set_leave_requests_updated_at();

-- Enable Row Level Security (RLS)
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;

-- Define RLS Policy
DROP POLICY IF EXISTS rls_leave_requests ON public.leave_requests;
CREATE POLICY rls_leave_requests ON public.leave_requests FOR ALL TO authenticated
  USING (
    -- 1. Standard employee accessing their own leave requests
    employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
    -- 2. Admin/Manager accessing requests matching their location scope
    OR (
      public.current_user_role() IN ('super_admin', 'admin', 'manager')
      AND (
        (SELECT location_id FROM public.employees WHERE id = employee_id) = public.user_location_id()
        OR public.is_super_admin()
      )
    )
  )
  WITH CHECK (
    -- 1. Standard employee creating/updating their own leave requests
    employee_id IN (SELECT id FROM public.employees WHERE user_id = auth.uid())
    -- 2. Admin/Manager creating/updating requests within their location scope
    OR (
      public.current_user_role() IN ('super_admin', 'admin', 'manager')
      AND (
        (SELECT location_id FROM public.employees WHERE id = employee_id) = public.user_location_id()
        OR public.is_super_admin()
      )
    )
  );
