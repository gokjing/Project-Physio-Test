-- Grant import deletion to roles that can manage ERP imports.

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    'import.delete'::app_function_permission
FROM user_profiles
WHERE user_profiles.role IN ('admin', 'manager', 'super_admin')
ON CONFLICT (user_id, permission_key) DO NOTHING;
