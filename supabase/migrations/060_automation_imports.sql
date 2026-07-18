-- 060_automation_imports.sql
-- Daily ERP automation settings, file configs, run tracking, and private storage bucket.

INSERT INTO storage.buckets (id, name, public)
VALUES ('erp-imports', 'erp-imports', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE TABLE IF NOT EXISTS automation_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT false,
    daily_run_time TIME NOT NULL DEFAULT '22:00',
    timezone TEXT NOT NULL DEFAULT 'Asia/Saigon',
    erp_login_url TEXT,
    erp_export_url TEXT,
    erp_username TEXT,
    erp_password_encrypted TEXT,
    send_success_email BOOLEAN NOT NULL DEFAULT true,
    send_failure_email BOOLEAN NOT NULL DEFAULT true,
    email_subject_prefix TEXT NOT NULL DEFAULT '[Prime Motion ERP Import]',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_automation_settings_location UNIQUE (location_id)
);

CREATE TABLE IF NOT EXISTS automation_file_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    settings_id UUID NOT NULL REFERENCES automation_settings(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    file_key TEXT NOT NULL,
    display_name TEXT NOT NULL,
    erp_export_label TEXT NOT NULL,
    import_type TEXT NOT NULL,
    run_order INT NOT NULL,
    required BOOLEAN NOT NULL DEFAULT true,
    enabled BOOLEAN NOT NULL DEFAULT true,
    min_row_count INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_automation_file_config_key UNIQUE (settings_id, file_key),
    CONSTRAINT automation_file_key_check CHECK (file_key IN ('patients', 'appointments', 'invoices', 'invoice_items')),
    CONSTRAINT automation_import_type_check CHECK (import_type IN ('patients', 'appointments', 'invoices', 'invoice_items')),
    CONSTRAINT automation_min_row_count_check CHECK (min_row_count >= 0)
);

CREATE TABLE IF NOT EXISTS automation_notification_recipients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    settings_id UUID NOT NULL REFERENCES automation_settings(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_automation_recipient_email UNIQUE (settings_id, email)
);

CREATE TABLE IF NOT EXISTS automation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    settings_id UUID REFERENCES automation_settings(id) ON DELETE SET NULL,
    run_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    triggered_by TEXT NOT NULL DEFAULT 'manual',
    started_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    finished_at TIMESTAMP WITH TIME ZONE,
    error_summary JSONB,
    snapshot JSONB,
    notification_summary JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT automation_run_status_check CHECK (status IN ('pending', 'downloading', 'uploaded', 'processing', 'blocked', 'failed', 'completed'))
);

CREATE INDEX IF NOT EXISTS idx_automation_runs_location_date ON automation_runs(location_id, run_date DESC);
CREATE INDEX IF NOT EXISTS idx_automation_runs_status ON automation_runs(status);

CREATE TABLE IF NOT EXISTS automation_run_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES automation_runs(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    file_config_id UUID REFERENCES automation_file_configs(id) ON DELETE SET NULL,
    file_key TEXT NOT NULL,
    import_type TEXT NOT NULL,
    original_file_name TEXT,
    storage_path TEXT,
    import_log_id UUID REFERENCES import_logs(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    row_count INT NOT NULL DEFAULT 0,
    downloaded_at TIMESTAMP WITH TIME ZONE,
    uploaded_at TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,
    validation_summary JSONB,
    unresolved_mappings JSONB,
    error_summary JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_automation_run_file_key UNIQUE (run_id, file_key),
    CONSTRAINT automation_run_file_key_check CHECK (file_key IN ('patients', 'appointments', 'invoices', 'invoice_items')),
    CONSTRAINT automation_run_import_type_check CHECK (import_type IN ('patients', 'appointments', 'invoices', 'invoice_items')),
    CONSTRAINT automation_run_file_status_check CHECK (status IN ('pending', 'downloaded', 'uploaded', 'validated', 'no_data_review', 'no_data_approved', 'blocked', 'committed', 'failed'))
);

CREATE INDEX IF NOT EXISTS idx_automation_run_files_run_id ON automation_run_files(run_id);
CREATE INDEX IF NOT EXISTS idx_automation_run_files_import_log_id ON automation_run_files(import_log_id);

ALTER TABLE automation_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_automation_settings ON automation_settings;
CREATE POLICY rls_automation_settings ON automation_settings FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE automation_file_configs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_automation_file_configs ON automation_file_configs;
CREATE POLICY rls_automation_file_configs ON automation_file_configs FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE automation_notification_recipients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_automation_notification_recipients ON automation_notification_recipients;
CREATE POLICY rls_automation_notification_recipients ON automation_notification_recipients FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE automation_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_automation_runs ON automation_runs;
CREATE POLICY rls_automation_runs ON automation_runs FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE automation_run_files ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_automation_run_files ON automation_run_files;
CREATE POLICY rls_automation_run_files ON automation_run_files FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());
