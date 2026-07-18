-- 039_admin_user_permissions.sql
-- Add administration user-management function permissions.

ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'admin.users.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'admin.users.write';
