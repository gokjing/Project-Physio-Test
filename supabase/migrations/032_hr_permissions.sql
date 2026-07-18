-- 032_hr_permissions.sql
-- Add HR module function permissions.

ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'hr.employees.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'hr.employees.write';
