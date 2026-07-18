-- 027_crm_referral_id.sql
-- 1. Add referral_id, partner_category, and referred_name columns to partners table
ALTER TABLE partners
    ADD COLUMN IF NOT EXISTS referral_id VARCHAR(100),
    ADD COLUMN IF NOT EXISTS partner_category VARCHAR(100) DEFAULT 'Physicians',
    ADD COLUMN IF NOT EXISTS referred_name VARCHAR(255);

-- Ensure referral_id is unique per location (excluding nulls)
CREATE UNIQUE INDEX IF NOT EXISTS idx_partners_location_referral_id 
    ON partners (location_id, referral_id) 
    WHERE referral_id IS NOT NULL AND referral_id <> '';

-- 2. Recreate mv_partner_referrals to match by patients.referral_extra_information = partners.referral_id
-- fall back to source_partner_id if no referral_id match is found
DROP MATERIALIZED VIEW IF EXISTS mv_partner_referrals;

CREATE MATERIALIZED VIEW mv_partner_referrals AS
SELECT
    pt.id AS partner_id,
    a.location_id,
    date_trunc('month', a.scheduled_at)::date AS month,
    COALESCE(SUM(a.revenue), 0.00) AS referral_revenue,
    COUNT(DISTINCT a.patient_id) AS referral_patients,
    COUNT(a.id) AS referral_sessions
FROM appointments a
JOIN patients p ON a.patient_id = p.id
JOIN partners pt ON (
    p.referral_extra_information = pt.referral_id
    OR p.source_partner_id = pt.id
)
WHERE pt.status <> 'archived'
  AND a.status = 'completed'
GROUP BY pt.id, a.location_id, date_trunc('month', a.scheduled_at)::date;

CREATE UNIQUE INDEX IF NOT EXISTS mv_partner_referrals_unique_idx
    ON mv_partner_referrals (location_id, partner_id, month);
