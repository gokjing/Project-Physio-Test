-- 010_audit_triggers.sql
-- Create audit log trigger function and apply it to CRM tables

-- 1. Trigger Function
CREATE OR REPLACE FUNCTION log_audit_event()
RETURNS TRIGGER SECURITY DEFINER AS $$
DECLARE
    v_location_id UUID;
    v_user_id UUID;
    v_record_id UUID;
    v_old_data JSONB := NULL;
    v_new_data JSONB := NULL;
BEGIN
    -- Determine user_id from Supabase Auth
    v_user_id := auth.uid();

    -- Determine record_id, location_id, old/new data based on operation
    IF (TG_OP = 'INSERT') THEN
        v_location_id := NEW.location_id;
        v_record_id := NEW.id;
        v_new_data := to_jsonb(NEW);
    ELSIF (TG_OP = 'UPDATE') THEN
        v_location_id := NEW.location_id;
        v_record_id := NEW.id;
        v_old_data := to_jsonb(OLD);
        v_new_data := to_jsonb(NEW);
    ELSIF (TG_OP = 'DELETE') THEN
        v_location_id := OLD.location_id;
        v_record_id := OLD.id;
        v_old_data := to_jsonb(OLD);
    END IF;

    -- Insert audit log
    INSERT INTO audit_logs (
        location_id,
        user_id,
        action,
        table_name,
        record_id,
        old_data,
        new_data
    ) VALUES (
        v_location_id,
        v_user_id,
        TG_OP,
        TG_TABLE_NAME,
        v_record_id,
        v_old_data,
        v_new_data
    );

    -- Return appropriate record for the trigger chain
    IF (TG_OP = 'DELETE') THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- 2. Apply Trigger to CRM Tables
-- A. partners
DROP TRIGGER IF EXISTS trg_audit_partners ON partners;
CREATE TRIGGER trg_audit_partners
AFTER INSERT OR UPDATE OR DELETE ON partners
FOR EACH ROW EXECUTE FUNCTION log_audit_event();

-- B. contacts
DROP TRIGGER IF EXISTS trg_audit_contacts ON contacts;
CREATE TRIGGER trg_audit_contacts
AFTER INSERT OR UPDATE OR DELETE ON contacts
FOR EACH ROW EXECUTE FUNCTION log_audit_event();

-- C. crm_opportunities
DROP TRIGGER IF EXISTS trg_audit_opportunities ON crm_opportunities;
CREATE TRIGGER trg_audit_opportunities
AFTER INSERT OR UPDATE OR DELETE ON crm_opportunities
FOR EACH ROW EXECUTE FUNCTION log_audit_event();

-- D. crm_activities
DROP TRIGGER IF EXISTS trg_audit_activities ON crm_activities;
CREATE TRIGGER trg_audit_activities
AFTER INSERT OR UPDATE OR DELETE ON crm_activities
FOR EACH ROW EXECUTE FUNCTION log_audit_event();

-- E. crm_tasks
DROP TRIGGER IF EXISTS trg_audit_tasks ON crm_tasks;
CREATE TRIGGER trg_audit_tasks
AFTER INSERT OR UPDATE OR DELETE ON crm_tasks
FOR EACH ROW EXECUTE FUNCTION log_audit_event();

-- F. crm_notes
DROP TRIGGER IF EXISTS trg_audit_notes ON crm_notes;
CREATE TRIGGER trg_audit_notes
AFTER INSERT OR UPDATE OR DELETE ON crm_notes
FOR EACH ROW EXECUTE FUNCTION log_audit_event();
