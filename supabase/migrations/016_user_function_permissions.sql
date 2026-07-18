-- 016_user_function_permissions.sql
-- Per-user backend function permissions managed by admins.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_function_permission') THEN
        CREATE TYPE app_function_permission AS ENUM (
            'analytics.overview.read',
            'analytics.daily.read',
            'analytics.therapists.read',
            'crm.partners.read',
            'crm.partners.write',
            'crm.contacts.read',
            'crm.contacts.write',
            'crm.calendar.read',
            'crm.calendar.write',
            'crm.scrumboard.read',
            'crm.scrumboard.write',
            'crm.tasks.read',
            'crm.tasks.write',
            'crm.reports.read',
            'import.upload',
            'import.preview',
            'import.validate',
            'import.commit',
            'import.mapping.read',
            'import.mapping.write',
            'import.logs.read',
            'audit.logs.read'
        );
    END IF;
END$$;

CREATE TABLE IF NOT EXISTS user_function_permissions (
    user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    permission_key app_function_permission NOT NULL,
    granted_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    PRIMARY KEY (user_id, permission_key)
);

CREATE INDEX IF NOT EXISTS idx_user_function_permissions_permission
    ON user_function_permissions (permission_key);

ALTER TABLE user_function_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS select_own_function_permissions ON user_function_permissions;
CREATE POLICY select_own_function_permissions
    ON user_function_permissions FOR SELECT TO authenticated
    USING (
        user_id = auth.uid()
        OR public.current_user_role() = 'super_admin'
        OR (
            public.current_user_role() = 'admin'
            AND EXISTS (
                SELECT 1
                FROM user_profiles target_user
                WHERE target_user.id = user_function_permissions.user_id
                  AND target_user.location_id = public.user_location_id()
            )
        )
    );

DROP POLICY IF EXISTS manage_function_permissions ON user_function_permissions;
CREATE POLICY manage_function_permissions
    ON user_function_permissions FOR ALL TO authenticated
    USING (
        public.current_user_role() = 'super_admin'
        OR (
            public.current_user_role() = 'admin'
            AND EXISTS (
                SELECT 1
                FROM user_profiles target_user
                WHERE target_user.id = user_function_permissions.user_id
                  AND target_user.location_id = public.user_location_id()
            )
        )
    )
    WITH CHECK (
        public.current_user_role() = 'super_admin'
        OR (
            public.current_user_role() = 'admin'
            AND EXISTS (
                SELECT 1
                FROM user_profiles target_user
                WHERE target_user.id = user_function_permissions.user_id
                  AND target_user.location_id = public.user_location_id()
            )
        )
    );

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    permission_key::app_function_permission
FROM user_profiles
CROSS JOIN (
    VALUES
        ('analytics.overview.read'),
        ('analytics.daily.read'),
        ('analytics.therapists.read'),
        ('crm.partners.read'),
        ('crm.partners.write'),
        ('crm.contacts.read'),
        ('crm.contacts.write'),
        ('crm.calendar.read'),
        ('crm.calendar.write'),
        ('crm.scrumboard.read'),
        ('crm.scrumboard.write'),
        ('crm.tasks.read'),
        ('crm.tasks.write'),
        ('crm.reports.read')
) staff_defaults(permission_key)
WHERE user_profiles.role IN ('staff', 'manager')
ON CONFLICT (user_id, permission_key) DO NOTHING;

INSERT INTO user_function_permissions (user_id, permission_key)
SELECT
    user_profiles.id,
    permission_key::app_function_permission
FROM user_profiles
CROSS JOIN (
    VALUES
        ('import.upload'),
        ('import.preview'),
        ('import.validate'),
        ('import.commit'),
        ('import.mapping.read'),
        ('import.mapping.write'),
        ('import.logs.read')
) manager_defaults(permission_key)
WHERE user_profiles.role = 'manager'
ON CONFLICT (user_id, permission_key) DO NOTHING;
