-- 028_crm_partner_followups.sql
-- Add follow-up outreach fields to partners table

ALTER TABLE partners
    ADD COLUMN IF NOT EXISTS last_touch_date TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS contact_interval INTEGER DEFAULT 30,
    ADD COLUMN IF NOT EXISTS next_follow_up TIMESTAMP WITH TIME ZONE;

-- Create index on next_follow_up for fast scheduling lookups
CREATE INDEX IF NOT EXISTS idx_partners_next_follow_up ON partners (next_follow_up);

-- Function to automatically calculate next_follow_up
CREATE OR REPLACE FUNCTION fn_calculate_next_follow_up()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.last_touch_date IS NOT NULL THEN
        NEW.next_follow_up := NEW.last_touch_date + (COALESCE(NEW.contact_interval, 30) * INTERVAL '1 day');
    ELSE
        NEW.next_follow_up := NULL;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to recalculate next_follow_up on partners table changes
DROP TRIGGER IF EXISTS trg_partners_follow_up ON partners;
CREATE TRIGGER trg_partners_follow_up
    BEFORE INSERT OR UPDATE OF last_touch_date, contact_interval ON partners
    FOR EACH ROW
    EXECUTE FUNCTION fn_calculate_next_follow_up();
