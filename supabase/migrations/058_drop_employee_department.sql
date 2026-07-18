-- 058_drop_employee_department.sql
-- Department is no longer tracked in the HR employee module.

DROP INDEX IF EXISTS idx_employees_department;

ALTER TABLE employees
    DROP COLUMN IF EXISTS department;
