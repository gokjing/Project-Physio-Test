-- 059_add_employee_cv_columns.sql
-- Add cv_url and cv_name columns to the employees table to support CV uploads.

ALTER TABLE employees
    ADD COLUMN IF NOT EXISTS cv_url TEXT,
    ADD COLUMN IF NOT EXISTS cv_name TEXT;
