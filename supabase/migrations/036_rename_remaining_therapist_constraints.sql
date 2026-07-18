-- 036_rename_remaining_therapist_constraints.sql
-- Rename remaining therapists constraints to employee constraints if they still exist.

DO $$
BEGIN
    -- 1. unique_location_therapist_code
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'unique_location_therapist_code'
    ) THEN
        ALTER TABLE employees RENAME CONSTRAINT unique_location_therapist_code TO unique_location_employee_code;
    END IF;

    -- 2. unique_location_erp_therapist
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'unique_location_erp_therapist'
    ) THEN
        ALTER TABLE employee_mapping RENAME CONSTRAINT unique_location_erp_therapist TO unique_location_erp_employee;
    END IF;
END$$;
