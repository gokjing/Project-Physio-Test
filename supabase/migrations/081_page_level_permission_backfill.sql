-- 081_page_level_permission_backfill.sql
-- Preserve current access after moving broad module permissions to page-level keys.

INSERT INTO user_function_permissions (user_id, permission_key, granted_by)
SELECT
    existing.user_id,
    mapping.new_permission::app_function_permission,
    existing.granted_by
FROM user_function_permissions existing
JOIN (
    VALUES
        ('analytics.therapists.read', 'analytics.clients_profile.read'),
        ('analytics.overview.read', 'analytics.insights.read'),
        ('clinics.read', 'operations.daily.read'),
        ('clinics.read', 'operations.appointments.read'),
        ('clinics.read', 'operations.backlog.read'),
        ('clinics.read', 'operations.channeling.read'),
        ('crm.reports.read', 'crm.referral_performance.read'),
        ('reports.read', 'reports.om_commissions.read'),
        ('reports.read', 'reports.partners_commissions.read'),
        ('reports.read', 'reports.therapists_abr.read'),
        ('reports.read', 'reports.pdf_export.read'),
        ('hr.employees.read', 'hr.abr.read'),
        ('hr.employees.read', 'hr.leave.read'),
        ('import.upload', 'admin.import.read'),
        ('import.preview', 'admin.import.read'),
        ('import.validate', 'admin.import.read'),
        ('import.commit', 'admin.import.read'),
        ('import.delete', 'admin.import.read'),
        ('import.mapping.read', 'admin.import.read'),
        ('import.mapping.write', 'admin.import.read'),
        ('import.logs.read', 'admin.import.read')
) AS mapping(old_permission, new_permission)
    ON existing.permission_key::text = mapping.old_permission
ON CONFLICT (user_id, permission_key) DO NOTHING;

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    permission.permission_key::app_function_permission
FROM user_profiles
CROSS JOIN (
    VALUES
        ('analytics.clients_profile.read'),
        ('analytics.insights.read'),
        ('operations.daily.read'),
        ('operations.appointments.read'),
        ('operations.backlog.read'),
        ('operations.channeling.read'),
        ('crm.referral_performance.read'),
        ('reports.om_commissions.read'),
        ('reports.partners_commissions.read'),
        ('reports.therapists_abr.read'),
        ('reports.pdf_export.read'),
        ('hr.abr.read'),
        ('hr.leave.read'),
        ('admin.import.read')
) AS permission(permission_key)
WHERE user_profiles.role IN ('admin', 'super_admin')
ON CONFLICT (user_id, permission_key) DO NOTHING;
