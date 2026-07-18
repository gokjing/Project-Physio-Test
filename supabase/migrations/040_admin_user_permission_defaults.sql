-- 040_admin_user_permission_defaults.sql
-- Backfill user-management permissions for existing admin accounts.

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    permission.permission_key::app_function_permission
FROM user_profiles
CROSS JOIN (
    VALUES
        ('admin.users.read'),
        ('admin.users.write')
) AS permission(permission_key)
WHERE user_profiles.role IN ('admin', 'super_admin')
ON CONFLICT (user_id, permission_key) DO NOTHING;
