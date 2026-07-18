DO $$
BEGIN
    IF EXISTS (
        SELECT 1 
        FROM pg_type t 
        JOIN pg_enum e ON t.oid = e.enumtypid 
        WHERE t.typname = 'app_function_permission' AND e.enumlabel = 'crm.pipeline.read'
    ) THEN
        RAISE NOTICE 'Migration 029 already applied, skipping...';
    ELSE
        CREATE TYPE app_function_permission_new AS ENUM (
            'analytics.overview.read',
            'analytics.daily.read',
            'analytics.therapists.read',
            'clinics.read',
            'documents.read',
            'documents.write',
            'crm.partners.read',
            'crm.partners.write',
            'crm.contacts.read',
            'crm.contacts.write',
            'crm.calendar.read',
            'crm.calendar.write',
            'crm.pipeline.read',
            'crm.pipeline.write',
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

        ALTER TABLE user_function_permissions
            ALTER COLUMN permission_key TYPE app_function_permission_new
            USING CASE permission_key::text
                WHEN 'crm.scrumboard.read' THEN 'crm.pipeline.read'::app_function_permission_new
                WHEN 'crm.scrumboard.write' THEN 'crm.pipeline.write'::app_function_permission_new
                ELSE permission_key::text::app_function_permission_new
            END;

        DROP TYPE app_function_permission;
        ALTER TYPE app_function_permission_new RENAME TO app_function_permission;
    END IF;
END$$;
