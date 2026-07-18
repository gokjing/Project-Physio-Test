-- 033_consolidate_therapists_to_employees.sql
-- Make employees the canonical people table used by HR, scheduling, imports, and practitioner KPIs.

DROP MATERIALIZED VIEW IF EXISTS mv_therapist_performance;
DROP MATERIALIZED VIEW IF EXISTS mv_employee_performance;
DROP MATERIALIZED VIEW IF EXISTS mv_therapist_summary;
DROP MATERIALIZED VIEW IF EXISTS mv_employee_summary;

DO $$
BEGIN
    IF to_regclass('public.employees') IS NULL AND to_regclass('public.therapists') IS NOT NULL THEN
        ALTER TABLE therapists RENAME TO employees;
    END IF;
END$$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'employees' AND column_name = 'therapist_code'
    ) THEN
        ALTER TABLE employees RENAME COLUMN therapist_code TO employee_code;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'employees' AND column_name = 'specialization'
    ) THEN
        ALTER TABLE employees RENAME COLUMN specialization TO position;
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'unique_location_therapist_code'
    ) THEN
        ALTER TABLE employees RENAME CONSTRAINT unique_location_therapist_code TO unique_location_employee_code;
    END IF;
END$$;


ALTER TABLE employees
    ADD COLUMN IF NOT EXISTS phone TEXT,
    ADD COLUMN IF NOT EXISTS email TEXT,
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS department TEXT,
    ADD COLUMN IF NOT EXISTS employment_type TEXT,
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS employee_status TEXT,
    ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

UPDATE employees
SET employee_status = CASE
    WHEN status = 'active' THEN 'Active'
    ELSE 'Terminated'
END
WHERE employee_status IS NULL;

ALTER TABLE employees
    ALTER COLUMN employee_status SET DEFAULT 'Probation',
    ALTER COLUMN employee_status SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'employees_employee_status_check'
    ) THEN
        ALTER TABLE employees
            ADD CONSTRAINT employees_employee_status_check
            CHECK (employee_status IN ('Probation', 'Active', 'On Leave', 'Resigned', 'Terminated', 'Archived'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'employees_employment_type_check'
    ) THEN
        ALTER TABLE employees
            ADD CONSTRAINT employees_employment_type_check
            CHECK (employment_type IS NULL OR employment_type IN ('Full-time', 'Part-time', 'Contractor', 'Intern'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'employees_valid_dates'
    ) THEN
        ALTER TABLE employees
            ADD CONSTRAINT employees_valid_dates
            CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'employees_manager_not_self'
    ) THEN
        ALTER TABLE employees
            ADD CONSTRAINT employees_manager_not_self
            CHECK (manager_id IS NULL OR manager_id <> id);
    END IF;
END$$;

DO $$
BEGIN
    IF to_regclass('public.employee_mapping') IS NULL AND to_regclass('public.therapist_mapping') IS NOT NULL THEN
        ALTER TABLE therapist_mapping RENAME TO employee_mapping;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'employee_mapping' AND column_name = 'erp_therapist_code'
    ) THEN
        ALTER TABLE employee_mapping RENAME COLUMN erp_therapist_code TO erp_employee_code;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'employee_mapping' AND column_name = 'therapist_id'
    ) THEN
        ALTER TABLE employee_mapping RENAME COLUMN therapist_id TO employee_id;
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'unique_location_erp_therapist'
    ) THEN
        ALTER TABLE employee_mapping RENAME CONSTRAINT unique_location_erp_therapist TO unique_location_erp_employee;
    END IF;
END$$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name = 'therapist_id'
    ) THEN
        ALTER TABLE appointments RENAME COLUMN therapist_id TO employee_id;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'clinic_capacity_settings' AND column_name = 'therapist_id'
    ) THEN
        ALTER TABLE clinic_capacity_settings RENAME COLUMN therapist_id TO employee_id;
    END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_employees_location_id ON employees(location_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);
CREATE INDEX IF NOT EXISTS idx_employees_employee_status ON employees(employee_status);
CREATE INDEX IF NOT EXISTS idx_employees_department ON employees(department);
CREATE INDEX IF NOT EXISTS idx_employees_manager ON employees(manager_id);
CREATE INDEX IF NOT EXISTS idx_appointments_employee_id ON appointments(employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_mapping_employee ON employee_mapping(employee_id);
CREATE INDEX IF NOT EXISTS idx_clinic_capacity_settings_employee
    ON clinic_capacity_settings (location_id, employee_id, effective_from, effective_to);

CREATE OR REPLACE FUNCTION set_employees_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_employees_updated_at ON employees;
CREATE TRIGGER trg_employees_updated_at
BEFORE UPDATE ON employees
FOR EACH ROW EXECUTE FUNCTION set_employees_updated_at();

ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_therapists ON employees;
DROP POLICY IF EXISTS rls_employees ON employees;
CREATE POLICY rls_employees ON employees FOR ALL TO authenticated
    USING (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    )
    WITH CHECK (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    );

ALTER TABLE employee_mapping ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_therapist_mapping ON employee_mapping;
DROP POLICY IF EXISTS rls_employee_mapping ON employee_mapping;
CREATE POLICY rls_employee_mapping ON employee_mapping FOR ALL TO authenticated
    USING (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    )
    WITH CHECK (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    );

CREATE MATERIALIZED VIEW mv_employee_summary AS
SELECT
    a.employee_id,
    a.location_id,
    date_trunc('month', a.scheduled_at)::date AS period_month,
    COUNT(a.id) FILTER (WHERE a.status = 'completed') AS completed_sessions,
    COALESCE(SUM(a.revenue) FILTER (WHERE a.status = 'completed'), 0.00) AS revenue,
    COUNT(DISTINCT a.patient_id) FILTER (WHERE a.status = 'completed') AS unique_patients
FROM appointments a
WHERE a.employee_id IS NOT NULL
GROUP BY a.employee_id, a.location_id, date_trunc('month', a.scheduled_at)::date;

CREATE UNIQUE INDEX mv_employee_summary_unique_idx
    ON mv_employee_summary (location_id, employee_id, period_month);

CREATE MATERIALIZED VIEW mv_employee_performance AS
SELECT
    a.id AS appointment_id,
    a.location_id,
    l.name AS location,
    a.patient_id,
    a.employee_id,
    e.full_name AS employee_name,
    a.scheduled_at AS appointment_start,
    a.end_at AS appointment_end,
    a.status,
    (a.status = 'completed'::appointment_status) AS is_completed,
    CASE
        WHEN a.status = 'completed'::appointment_status THEN 1
        ELSE 0
    END AS sessions_delivered,
    CASE
        WHEN a.status = 'completed'::appointment_status AND a.end_at IS NOT NULL
            THEN GREATEST(EXTRACT(EPOCH FROM (a.end_at - a.scheduled_at)) / 3600.0, 0)
        WHEN a.status = 'completed'::appointment_status
            THEN 1
        ELSE 0
    END AS delivered_hours
FROM appointments a
JOIN locations l ON l.id = a.location_id
LEFT JOIN employees e ON e.id = a.employee_id
WHERE a.archived = FALSE
  AND a.archived_at IS NULL;

CREATE UNIQUE INDEX mv_employee_performance_unique_idx
    ON mv_employee_performance (appointment_id);
CREATE INDEX mv_employee_performance_filter_idx
    ON mv_employee_performance (location_id, employee_id, appointment_start);

CREATE OR REPLACE FUNCTION refresh_analytics_views()
RETURNS VOID SECURITY DEFINER AS $$
BEGIN
    REFRESH MATERIALIZED VIEW mv_daily_summary;
    REFRESH MATERIALIZED VIEW mv_employee_summary;
    REFRESH MATERIALIZED VIEW mv_partner_referrals;
    REFRESH MATERIALIZED VIEW mv_invoice_item_analytics;
    REFRESH MATERIALIZED VIEW mv_sales_sessions_daily;
    REFRESH MATERIALIZED VIEW mv_employee_performance;
END;
$$ LANGUAGE plpgsql;
