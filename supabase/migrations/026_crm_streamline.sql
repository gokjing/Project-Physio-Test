-- 026_crm_streamline.sql
-- Streamline CRM referral tracking with partner commission and clinic-specific pipeline stages.

ALTER TABLE partners
    ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(15, 2) DEFAULT 0.00;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'opportunity_stage_new') THEN
        CREATE TYPE opportunity_stage_new AS ENUM (
            'prospect',
            'first_contact',
            'discussion',
            'agreement_pending',
            'active_referrer',
            'inactive'
        );
    END IF;
END$$;

ALTER TABLE crm_opportunities
    ALTER COLUMN stage DROP DEFAULT;

ALTER TABLE crm_opportunities
    ALTER COLUMN stage TYPE opportunity_stage_new
    USING CASE stage::text
        WHEN 'lead' THEN 'prospect'::opportunity_stage_new
        WHEN 'qualification' THEN 'first_contact'::opportunity_stage_new
        WHEN 'proposal' THEN 'discussion'::opportunity_stage_new
        WHEN 'negotiation' THEN 'agreement_pending'::opportunity_stage_new
        WHEN 'won' THEN 'active_referrer'::opportunity_stage_new
        WHEN 'lost' THEN 'inactive'::opportunity_stage_new
        ELSE 'prospect'::opportunity_stage_new
    END;

ALTER TABLE crm_opportunities
    ALTER COLUMN stage SET DEFAULT 'prospect'::opportunity_stage_new;

DROP TYPE opportunity_stage;
ALTER TYPE opportunity_stage_new RENAME TO opportunity_stage;

DROP MATERIALIZED VIEW IF EXISTS mv_partner_referrals;

CREATE MATERIALIZED VIEW mv_partner_referrals AS
SELECT
    p.source_partner_id AS partner_id,
    a.location_id,
    date_trunc('month', a.scheduled_at)::date AS month,
    COALESCE(SUM(a.revenue), 0.00) AS referral_revenue,
    COUNT(DISTINCT a.patient_id) AS referral_patients,
    COUNT(a.id) AS referral_sessions
FROM appointments a
JOIN patients p ON a.patient_id = p.id
WHERE p.source_partner_id IS NOT NULL
  AND a.status = 'completed'
GROUP BY p.source_partner_id, a.location_id, date_trunc('month', a.scheduled_at)::date;

CREATE UNIQUE INDEX IF NOT EXISTS mv_partner_referrals_unique_idx
    ON mv_partner_referrals (location_id, partner_id, month);
