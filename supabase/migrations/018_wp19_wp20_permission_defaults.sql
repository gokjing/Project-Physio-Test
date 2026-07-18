-- 018_wp19_wp20_permission_defaults.sql
-- Grant employee document access to employees and clinic oversight to managers.

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    'documents.read'::app_function_permission
FROM user_profiles
WHERE user_profiles.role IN ('staff', 'manager')
ON CONFLICT (user_id, permission_key) DO NOTHING;

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    'clinics.read'::app_function_permission
FROM user_profiles
WHERE user_profiles.role = 'manager'
ON CONFLICT (user_id, permission_key) DO NOTHING;
