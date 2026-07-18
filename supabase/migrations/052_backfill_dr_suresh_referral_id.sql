-- 052_backfill_dr_suresh_referral_id.sql
-- Move existing Dr. Suresh referral clients onto the partner referral ID.

UPDATE patients
SET referral_extra_information = 'CLIN-001'
WHERE client_source_detail = 'Dr. Suresh';

DO $$
BEGIN
    IF to_regprocedure('public.refresh_analytics_views()') IS NOT NULL THEN
        PERFORM public.refresh_analytics_views();
    END IF;
END;
$$;
