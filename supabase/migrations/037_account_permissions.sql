-- 037_account_permissions.sql
-- Add account workspace permission used by default user creation.

ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'account.read';
