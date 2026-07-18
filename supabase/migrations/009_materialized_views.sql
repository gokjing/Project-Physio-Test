-- 009_materialized_views.sql
-- Create materialized views for optimized dashboard analytics queries

-- 1. Daily Summary View
DROP MATERIALIZED VIEW IF EXISTS mv_daily_summary;
CREATE MATERIALIZED VIEW mv_daily_summary AS
SELECT
    a.scheduled_at::date AS date,
    a.location_id,
    COALESCE(SUM(a.revenue), 0.00) AS revenue,
    COUNT(a.id) FILTER (WHERE a.status = 'completed') AS visits,
    COUNT(DISTINCT a.patient_id) FILTER (WHERE p.created_at::date = a.scheduled_at::date) AS new_patients,
    COUNT(DISTINCT a.patient_id) FILTER (WHERE p.created_at::date < a.scheduled_at::date) AS returning_patients,
    COUNT(a.id) FILTER (WHERE a.status = 'completed') AS completed,
    COUNT(a.id) FILTER (WHERE a.status = 'cancelled') AS cancelled,
    COUNT(a.id) FILTER (WHERE a.status = 'no_show') AS no_show
FROM appointments a
JOIN patients p ON a.patient_id = p.id
GROUP BY a.scheduled_at::date, a.location_id;

-- Unique index to support CONCURRENT refresh
CREATE UNIQUE INDEX IF NOT EXISTS mv_daily_summary_unique_idx ON mv_daily_summary (location_id, date);


-- 2. Therapist Summary View
DROP MATERIALIZED VIEW IF EXISTS mv_therapist_summary;
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name = 'therapist_id'
    ) THEN
        EXECUTE 'CREATE MATERIALIZED VIEW mv_therapist_summary AS
        SELECT
            a.therapist_id,
            a.location_id,
            date_trunc(''month'', a.scheduled_at)::date AS period_month,
            COUNT(a.id) FILTER (WHERE a.status = ''completed'') AS completed_sessions,
            COALESCE(SUM(a.revenue) FILTER (WHERE a.status = ''completed''), 0.00) AS revenue,
            COUNT(DISTINCT a.patient_id) FILTER (WHERE a.status = ''completed'') AS unique_patients
        FROM appointments a
        WHERE a.therapist_id IS NOT NULL
        GROUP BY a.therapist_id, a.location_id, date_trunc(''month'', a.scheduled_at)::date';

        EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS mv_therapist_summary_unique_idx ON mv_therapist_summary (location_id, therapist_id, period_month)';
    END IF;
END$$;


-- 3. Partner Referrals View
DROP MATERIALIZED VIEW IF EXISTS mv_partner_referrals;
CREATE MATERIALIZED VIEW mv_partner_referrals AS
SELECT
    p.source_partner_id AS partner_id,
    a.location_id,
    date_trunc('month', a.scheduled_at)::date AS month,
    COALESCE(SUM(a.revenue), 0.00) AS referral_revenue,
    COUNT(DISTINCT a.patient_id) AS referral_patients
FROM appointments a
JOIN patients p ON a.patient_id = p.id
WHERE p.source_partner_id IS NOT NULL
GROUP BY p.source_partner_id, a.location_id, date_trunc('month', a.scheduled_at)::date;

CREATE UNIQUE INDEX IF NOT EXISTS mv_partner_referrals_unique_idx ON mv_partner_referrals (location_id, partner_id, month);
