-- 050_partner_preferred_name.sql
-- Adds a friendly partner name for CRM partner records without changing referral ID ownership.
ALTER TABLE partners
  ADD COLUMN IF NOT EXISTS preferred_name VARCHAR(255);
