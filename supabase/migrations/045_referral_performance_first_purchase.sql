-- 045_referral_performance_first_purchase.sql
-- Update mv_partner_referrals to calculate metrics based only on the first completed appointment of each patient.

DROP MATERIALIZED VIEW IF EXISTS mv_partner_referrals;

CREATE MATERIALIZED VIEW mv_partner_referrals AS
WITH first_completed_appointments AS (
    SELECT DISTINCT ON (patient_id)
        id,
        location_id,
        patient_id,
        scheduled_at,
        revenue,
        status
    FROM appointments
    WHERE status = 'completed'
    ORDER BY patient_id, scheduled_at ASC
)
SELECT
    pt.id AS partner_id,
    fa.location_id,
    date_trunc('month', fa.scheduled_at)::date AS month,
    COALESCE(SUM(fa.revenue), 0.00) AS referral_revenue,
    COUNT(DISTINCT fa.patient_id) AS referral_patients,
    COUNT(fa.id) AS referral_sessions
FROM first_completed_appointments fa
JOIN patients p ON fa.patient_id = p.id
JOIN partners pt ON (
    p.referral_extra_information = pt.referral_id
    OR p.source_partner_id = pt.id
)
WHERE pt.status <> 'archived'
GROUP BY pt.id, fa.location_id, date_trunc('month', fa.scheduled_at)::date;

CREATE UNIQUE INDEX IF NOT EXISTS mv_partner_referrals_unique_idx
    ON mv_partner_referrals (location_id, partner_id, month);
