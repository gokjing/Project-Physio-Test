-- 080_page_level_permissions.sql
-- Add page-level access control permission keys.

ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'analytics.clients_profile.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'analytics.insights.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'operations.daily.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'operations.appointments.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'operations.backlog.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'operations.channeling.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'crm.referral_performance.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'reports.om_commissions.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'reports.partners_commissions.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'reports.therapists_abr.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'reports.pdf_export.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'hr.abr.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'hr.leave.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'admin.import.read';
