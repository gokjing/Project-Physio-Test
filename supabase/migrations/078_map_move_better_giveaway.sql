-- Map "CAMPAIGN | Move Better Giveaway | May 2026" to the Free Promo package type with 1 session sold
INSERT INTO public.invoice_item_category_mapping (
    item_name,
    item_type,
    analytics_category,
    service_category,
    package_type,
    sessions_sold
)
VALUES (
    'CAMPAIGN | Move Better Giveaway | May 2026',
    'Package',
    'service',
    'Physiotherapy',
    'Free Promo',
    1.00
)
ON CONFLICT (item_name) DO UPDATE
SET
    item_type = EXCLUDED.item_type,
    analytics_category = EXCLUDED.analytics_category,
    service_category = EXCLUDED.service_category,
    package_type = EXCLUDED.package_type,
    sessions_sold = EXCLUDED.sessions_sold;

-- Refresh all materialized views in public schema to update analytics data
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT matviewname FROM pg_matviews WHERE schemaname = 'public' LOOP
        BEGIN
            EXECUTE 'REFRESH MATERIALIZED VIEW CONCURRENTLY public.' || quote_ident(r.matviewname);
        EXCEPTION WHEN OTHERS THEN
            EXECUTE 'REFRESH MATERIALIZED VIEW public.' || quote_ident(r.matviewname);
        END;
    END LOOP;
END;
$$;
