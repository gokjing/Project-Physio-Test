-- 038_account_permission_defaults.sql
-- Backfill account workspace permission for existing users.

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    'account.read'::app_function_permission
FROM user_profiles
WHERE user_profiles.role IN ('staff', 'manager', 'admin', 'super_admin')
ON CONFLICT (user_id, permission_key) DO NOTHING;
