-- 017_employee_documents_and_clinics.sql
-- WP-19 employee document library and WP-20 clinic capacity support.

ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'clinics.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'documents.read';
ALTER TYPE app_function_permission ADD VALUE IF NOT EXISTS 'documents.write';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'employee_document_status') THEN
        CREATE TYPE employee_document_status AS ENUM ('draft', 'published', 'archived');
    END IF;
END$$;

CREATE TABLE IF NOT EXISTS employee_document_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    slug VARCHAR(100) NOT NULL UNIQUE,
    sort_order INT DEFAULT 0 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS employee_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID REFERENCES locations(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES employee_document_categories(id) ON DELETE RESTRICT,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    audience VARCHAR(150),
    is_onboarding BOOLEAN DEFAULT false NOT NULL,
    status employee_document_status DEFAULT 'published'::employee_document_status NOT NULL,
    created_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS employee_document_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES employee_documents(id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    mime_type VARCHAR(150),
    byte_size BIGINT DEFAULT 0 NOT NULL,
    notes TEXT,
    uploaded_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    published_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_employee_document_version UNIQUE (document_id, version_number)
);

CREATE TABLE IF NOT EXISTS clinic_capacity_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    therapist_id UUID REFERENCES therapists(id) ON DELETE CASCADE,
    slots_per_day INT DEFAULT 8 NOT NULL CHECK (slots_per_day > 0),
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to DATE,
    created_by UUID REFERENCES user_profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT clinic_capacity_valid_range CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

INSERT INTO employee_document_categories (name, slug, sort_order)
VALUES
    ('SOP', 'sop', 10),
    ('Guidance', 'guidance', 20),
    ('Training', 'training', 30),
    ('Manual', 'manual', 40),
    ('Other', 'other', 50)
ON CONFLICT (slug) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_employee_documents_location_status
    ON employee_documents (location_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_documents_category
    ON employee_documents (category_id);
CREATE INDEX IF NOT EXISTS idx_employee_document_versions_document
    ON employee_document_versions (document_id, version_number DESC);
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'clinic_capacity_settings' AND column_name = 'therapist_id'
    ) THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_clinic_capacity_settings_scope
            ON clinic_capacity_settings (location_id, therapist_id, effective_from, effective_to)';
    END IF;
END$$;

ALTER TABLE employee_document_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS select_employee_document_categories ON employee_document_categories;
CREATE POLICY select_employee_document_categories
    ON employee_document_categories FOR SELECT TO authenticated
    USING (true);
DROP POLICY IF EXISTS manage_employee_document_categories ON employee_document_categories;
CREATE POLICY manage_employee_document_categories
    ON employee_document_categories FOR ALL TO authenticated
    USING (public.current_user_role() IN ('super_admin', 'admin'))
    WITH CHECK (public.current_user_role() IN ('super_admin', 'admin'));

ALTER TABLE employee_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_employee_documents ON employee_documents;
CREATE POLICY rls_employee_documents
    ON employee_documents FOR ALL TO authenticated
    USING (
        location_id IS NULL
        OR location_id = public.user_location_id()
        OR public.is_super_admin()
    )
    WITH CHECK (
        location_id IS NULL
        OR location_id = public.user_location_id()
        OR public.is_super_admin()
    );

ALTER TABLE employee_document_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_employee_document_versions ON employee_document_versions;
CREATE POLICY rls_employee_document_versions
    ON employee_document_versions FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM employee_documents document
            WHERE document.id = employee_document_versions.document_id
              AND (
                  document.location_id IS NULL
                  OR document.location_id = public.user_location_id()
                  OR public.is_super_admin()
              )
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM employee_documents document
            WHERE document.id = employee_document_versions.document_id
              AND (
                  document.location_id IS NULL
                  OR document.location_id = public.user_location_id()
                  OR public.is_super_admin()
              )
        )
    );

ALTER TABLE clinic_capacity_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_clinic_capacity_settings ON clinic_capacity_settings;
CREATE POLICY rls_clinic_capacity_settings
    ON clinic_capacity_settings FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin())
    WITH CHECK (location_id = public.user_location_id() OR public.is_super_admin());

DROP TRIGGER IF EXISTS trg_audit_employee_documents ON employee_documents;
CREATE TRIGGER trg_audit_employee_documents
AFTER INSERT OR UPDATE OR DELETE ON employee_documents
FOR EACH ROW EXECUTE FUNCTION log_audit_event();

INSERT INTO storage.buckets (id, name, public)
VALUES ('employee-documents', 'employee-documents', false)
ON CONFLICT (id) DO NOTHING;
