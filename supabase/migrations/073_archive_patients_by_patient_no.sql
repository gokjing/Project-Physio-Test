-- Archive the requested patients by ERP Patient No after patient_no backfill.

UPDATE public.patients
SET
    archived = TRUE,
    archived_at = COALESCE(archived_at, timezone('utc'::text, now()))
WHERE patient_no IN ('727', '746', '747');

SELECT public.refresh_analytics_views();
