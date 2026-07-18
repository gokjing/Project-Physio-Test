-- 044_attach_partner_to_contact_creator.sql

-- 1. Update existing null created_by fields in contacts to a default user (super_admin) so they are not null
UPDATE contacts
SET created_by = 'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9'
WHERE created_by IS NULL;

-- 2. Update existing partners' created_by to match their contacts' created_by
UPDATE partners p
SET created_by = c.created_by
FROM contacts c
WHERE p.id = c.partner_id AND p.created_by IS NULL AND c.created_by IS NOT NULL;

-- If a partner still has no created_by, update it to the default user
UPDATE partners
SET created_by = 'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9'
WHERE created_by IS NULL;

-- 3. Create a trigger function to automatically update partner's created_by when a contact is created or updated
CREATE OR REPLACE FUNCTION update_partner_creator_from_contact()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.partner_id IS NOT NULL AND NEW.created_by IS NOT NULL THEN
        UPDATE partners
        SET created_by = NEW.created_by
        WHERE id = NEW.partner_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. Create the trigger
DROP TRIGGER IF EXISTS trigger_update_partner_creator_from_contact ON contacts;

CREATE TRIGGER trigger_update_partner_creator_from_contact
AFTER INSERT OR UPDATE OF partner_id, created_by ON contacts
FOR EACH ROW
EXECUTE FUNCTION update_partner_creator_from_contact();

-- 5. Recreate RLS policies for partners
DROP POLICY IF EXISTS rls_partners ON partners;
CREATE POLICY rls_partners ON partners FOR ALL TO authenticated
    USING (
        public.is_super_admin() OR
        public.current_user_role() = 'admin' OR
        (location_id = public.user_location_id() AND created_by = auth.uid())
    );

-- 6. Recreate RLS policies for contacts
DROP POLICY IF EXISTS rls_contacts ON contacts;
CREATE POLICY rls_contacts ON contacts FOR ALL TO authenticated
    USING (
        public.is_super_admin() OR
        public.current_user_role() = 'admin' OR
        (location_id = public.user_location_id() AND created_by = auth.uid())
    );

-- 7. Recreate RLS policies for crm_opportunities
DROP POLICY IF EXISTS rls_opportunities ON crm_opportunities;
CREATE POLICY rls_opportunities ON crm_opportunities FOR ALL TO authenticated
    USING (
        public.is_super_admin() OR
        public.current_user_role() = 'admin' OR
        (location_id = public.user_location_id() AND created_by = auth.uid())
    );

-- 8. Recreate RLS policies for crm_activities
DROP POLICY IF EXISTS rls_activities ON crm_activities;
CREATE POLICY rls_activities ON crm_activities FOR ALL TO authenticated
    USING (
        public.is_super_admin() OR
        public.current_user_role() = 'admin' OR
        (location_id = public.user_location_id() AND created_by = auth.uid())
    );

-- 9. Recreate RLS policies for crm_tasks
DROP POLICY IF EXISTS rls_tasks ON crm_tasks;
CREATE POLICY rls_tasks ON crm_tasks FOR ALL TO authenticated
    USING (
        public.is_super_admin() OR
        public.current_user_role() = 'admin' OR
        (location_id = public.user_location_id() AND created_by = auth.uid())
    );
