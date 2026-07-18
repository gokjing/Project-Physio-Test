-- 055_reports_permission.sql
-- Add the standalone Reports module permission.

ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'reports.read';
