-- 007_rls_policies.sql
-- Enable Row Level Security (RLS) on all tables and define location-scoped policies

-- 1. Helper function to check if the current user is a super_admin
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        CASE
            WHEN auth.jwt() ->> 'role' IN ('super_admin', 'admin', 'manager', 'staff')
                THEN auth.jwt() ->> 'role'
        END,
        (SELECT up.role::text FROM public.user_profiles up WHERE up.id = auth.uid())
    ) = 'super_admin';
$$;

-- 2. Helper function to get current user's location_id from JWT claims
CREATE OR REPLACE FUNCTION public.user_location_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        NULLIF(auth.jwt() ->> 'location_id', '')::uuid,
        (SELECT up.location_id FROM public.user_profiles up WHERE up.id = auth.uid())
    );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        CASE
            WHEN auth.jwt() ->> 'role' IN ('super_admin', 'admin', 'manager', 'staff')
                THEN auth.jwt() ->> 'role'
        END,
        (SELECT up.role::text FROM public.user_profiles up WHERE up.id = auth.uid())
    );
$$;

-- Helper macro to enable RLS and create standard location policies on a table
-- In PostgreSQL migrations, we execute these directly for all tables.

-- List of tables:
-- locations, user_profiles, import_logs, audit_logs
-- partners, contacts, crm_opportunities, crm_activities, crm_tasks, crm_notes, crm_documents
-- services, therapists, patients, appointments, invoices, payments
-- staging_patients, staging_therapists, staging_services, staging_appointments, staging_invoices, staging_payments
-- partner_mapping, contact_mapping, service_mapping, therapist_mapping

-- --- locations policies ---
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS select_locations ON locations;
CREATE POLICY select_locations ON locations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS all_locations ON locations;
CREATE POLICY all_locations ON locations FOR ALL TO authenticated USING (public.is_super_admin());

-- --- user_profiles policies ---
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS all_user_profiles ON user_profiles;
CREATE POLICY all_user_profiles ON user_profiles FOR ALL TO authenticated
    USING (id = auth.uid() OR location_id = public.user_location_id() OR public.is_super_admin());

-- --- Standard Location-Scoped Tables ---
-- All other tables use strict location segregation, where a user can only view/write rows 
-- that match their location_id, unless they are a super_admin.

-- System tables
ALTER TABLE import_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_import_logs ON import_logs;
CREATE POLICY rls_import_logs ON import_logs FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_audit_logs ON audit_logs;
CREATE POLICY rls_audit_logs ON audit_logs FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

-- CRM tables
ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_partners ON partners;
CREATE POLICY rls_partners ON partners FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_contacts ON contacts;
CREATE POLICY rls_contacts ON contacts FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE crm_opportunities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_opportunities ON crm_opportunities;
CREATE POLICY rls_opportunities ON crm_opportunities FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE crm_activities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_activities ON crm_activities;
CREATE POLICY rls_activities ON crm_activities FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE crm_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_tasks ON crm_tasks;
CREATE POLICY rls_tasks ON crm_tasks FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE crm_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_notes ON crm_notes;
CREATE POLICY rls_notes ON crm_notes FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE crm_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_documents ON crm_documents;
CREATE POLICY rls_documents ON crm_documents FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

-- Analytics tables
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_services ON services;
CREATE POLICY rls_services ON services FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

DO $$
BEGIN
    IF to_regclass('public.therapists') IS NOT NULL THEN
        ALTER TABLE therapists ENABLE ROW LEVEL SECURITY;
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE tablename = 'therapists' AND policyname = 'rls_therapists'
        ) THEN
            CREATE POLICY rls_therapists ON therapists FOR ALL TO authenticated
                USING (location_id = public.user_location_id() OR public.is_super_admin());
        END IF;
    END IF;
END$$;

ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_patients ON patients;
CREATE POLICY rls_patients ON patients FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_appointments ON appointments;
CREATE POLICY rls_appointments ON appointments FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_invoices ON invoices;
CREATE POLICY rls_invoices ON invoices FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_payments ON payments;
CREATE POLICY rls_payments ON payments FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

-- Staging tables
ALTER TABLE staging_patients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_staging_patients ON staging_patients;
CREATE POLICY rls_staging_patients ON staging_patients FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE staging_therapists ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_staging_therapists ON staging_therapists;
CREATE POLICY rls_staging_therapists ON staging_therapists FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE staging_services ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_staging_services ON staging_services;
CREATE POLICY rls_staging_services ON staging_services FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE staging_appointments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_staging_appointments ON staging_appointments;
CREATE POLICY rls_staging_appointments ON staging_appointments FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE staging_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_staging_invoices ON staging_invoices;
CREATE POLICY rls_staging_invoices ON staging_invoices FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE staging_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_staging_payments ON staging_payments;
CREATE POLICY rls_staging_payments ON staging_payments FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

-- Mapping tables
ALTER TABLE partner_mapping ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_partner_mapping ON partner_mapping;
CREATE POLICY rls_partner_mapping ON partner_mapping FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE contact_mapping ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_contact_mapping ON contact_mapping;
CREATE POLICY rls_contact_mapping ON contact_mapping FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

ALTER TABLE service_mapping ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_service_mapping ON service_mapping;
CREATE POLICY rls_service_mapping ON service_mapping FOR ALL TO authenticated
    USING (location_id = public.user_location_id() OR public.is_super_admin());

DO $$
BEGIN
    IF to_regclass('public.therapist_mapping') IS NOT NULL THEN
        ALTER TABLE therapist_mapping ENABLE ROW LEVEL SECURITY;
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE tablename = 'therapist_mapping' AND policyname = 'rls_therapist_mapping'
        ) THEN
            CREATE POLICY rls_therapist_mapping ON therapist_mapping FOR ALL TO authenticated
                USING (location_id = public.user_location_id() OR public.is_super_admin());
        END IF;
    END IF;
END$$;
