-- 011_refresh_triggers.sql
-- Create function to refresh materialized views after transactional imports.

CREATE OR REPLACE FUNCTION refresh_analytics_views()
RETURNS VOID SECURITY DEFINER AS $$
BEGIN
    -- CONCURRENTLY cannot run inside commit_import(), which executes in a transaction.
    -- Unique indexes remain available for direct manual concurrent refreshes.
    REFRESH MATERIALIZED VIEW mv_daily_summary;
    REFRESH MATERIALIZED VIEW mv_therapist_summary;
    REFRESH MATERIALIZED VIEW mv_partner_referrals;
END;
$$ LANGUAGE plpgsql;
