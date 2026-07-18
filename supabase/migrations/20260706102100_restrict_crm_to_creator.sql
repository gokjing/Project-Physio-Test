-- Update RLS policies for CRM tables to restrict non-super-admins to their own records

-- Partners
DROP POLICY IF EXISTS rls_partners ON partners;
CREATE POLICY rls_partners ON partners FOR ALL TO authenticated
    USING (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()))
    WITH CHECK (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()));

-- Contacts
DROP POLICY IF EXISTS rls_contacts ON contacts;
CREATE POLICY rls_contacts ON contacts FOR ALL TO authenticated
    USING (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()))
    WITH CHECK (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()));

-- Opportunities
DROP POLICY IF EXISTS rls_opportunities ON crm_opportunities;
CREATE POLICY rls_opportunities ON crm_opportunities FOR ALL TO authenticated
    USING (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()))
    WITH CHECK (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()));

-- Activities
DROP POLICY IF EXISTS rls_activities ON crm_activities;
CREATE POLICY rls_activities ON crm_activities FOR ALL TO authenticated
    USING (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()))
    WITH CHECK (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()));

-- Tasks
DROP POLICY IF EXISTS rls_tasks ON crm_tasks;
CREATE POLICY rls_tasks ON crm_tasks FOR ALL TO authenticated
    USING (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()))
    WITH CHECK (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()));

-- Notes
DROP POLICY IF EXISTS rls_notes ON crm_notes;
CREATE POLICY rls_notes ON crm_notes FOR ALL TO authenticated
    USING (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()))
    WITH CHECK (public.is_super_admin() OR (location_id = public.user_location_id() AND created_by = auth.uid()));

-- Documents
DROP POLICY IF EXISTS rls_crm_documents ON crm_documents;
CREATE POLICY rls_crm_documents ON crm_documents FOR ALL TO authenticated
    USING (public.is_super_admin() OR (location_id = public.user_location_id() AND uploaded_by = auth.uid()))
    WITH CHECK (public.is_super_admin() OR (location_id = public.user_location_id() AND uploaded_by = auth.uid()));
