-- 048_partner_stage_and_category.sql
-- Update Partners Hub categories and add partner stage for referral ID eligibility.

ALTER TABLE partners
    ADD COLUMN IF NOT EXISTS partner_stage VARCHAR(100) DEFAULT 'Prospect';

UPDATE partners
SET partner_category = CASE
    WHEN partner_category = 'Physicians' THEN 'Clinical'
    WHEN partner_category = 'Organizations' THEN 'Non-clinical'
    WHEN partner_category IS NULL OR partner_category = '' THEN 'Clinical'
    ELSE partner_category
END;

UPDATE partners
SET partner_stage = 'Prospect'
WHERE partner_stage IS NULL OR partner_stage = '';
