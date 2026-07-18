-- 049_partner_stage_signed_label.sql
-- Shorten the referral-ready partner stage label.

UPDATE partners
SET partner_stage = 'Partnership Agreement Signed'
WHERE partner_stage = 'Active + Partnership Agreement Signed and Uploaded';
