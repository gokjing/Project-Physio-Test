-- Migration 076: Rename referrals category to referral and update mapping details

-- 1. Update client_source_mapping table (category rename and populating detail/raw from label if null)
UPDATE public.client_source_mapping
SET 
    client_source_category = CASE WHEN client_source_category = 'referrals' THEN 'referral' ELSE client_source_category END,
    client_source_detail = COALESCE(client_source_detail, client_source_label),
    client_source_raw = COALESCE(client_source_raw, client_source_label);

-- 2. Update derive_client_source function (defined before patients update as patients update uses it)
CREATE OR REPLACE FUNCTION public.derive_client_source(
    p_referral_type TEXT,
    p_referral_extra_information TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_referral_type TEXT := NULLIF(trim(coalesce(p_referral_type, '')), '');
    v_raw TEXT := NULLIF(trim(coalesce(p_referral_extra_information, '')), '');
    v_normalized_raw TEXT;
    v_parts TEXT[];
    v_prefix TEXT;
    v_category TEXT := 'other';
    v_label TEXT := 'Other';
    v_detail TEXT := NULL;
    v_type_rule public.client_source_mapping%ROWTYPE;
BEGIN
    IF v_raw IS NOT NULL THEN
        v_normalized_raw := regexp_replace(v_raw, '[[:space:]]*-[[:space:]]*', '-', 'g');
        v_parts := regexp_split_to_array(v_normalized_raw, '-');
        v_prefix := upper(trim(v_parts[1]));
    END IF;

    SELECT *
    INTO v_type_rule
    FROM public.client_source_mapping
    WHERE is_active = TRUE
      AND match_scope = 'referral_type'
      AND referral_type = v_referral_type
    ORDER BY priority, created_at
    LIMIT 1;

    IF FOUND THEN
        v_category := v_type_rule.client_source_category;
        
        -- Use detail_rule from mapping table
        v_detail := CASE v_type_rule.detail_rule
            WHEN 'raw' THEN COALESCE(v_raw, v_type_rule.client_source_detail)
            WHEN 'none' THEN NULL
            ELSE v_type_rule.client_source_detail
        END;

        -- Use detail_rule for v_raw (falling back to mapping's client_source_raw if raw info is null)
        v_raw := CASE v_type_rule.detail_rule
            WHEN 'raw' THEN COALESCE(v_raw, v_type_rule.client_source_raw)
            WHEN 'none' THEN NULL
            ELSE v_type_rule.client_source_raw
        END;
    ELSE
        IF v_raw IS NULL THEN
            v_detail := 'Other';
            v_raw := 'Other';
        END IF;
    END IF;

    v_label := CASE
        WHEN v_category = 'social_media' THEN COALESCE(v_raw, 'Social Media')
        WHEN v_category = 'marketing' THEN 'Marketing'
        WHEN v_category = 'referral' AND v_prefix = 'CLIN' THEN 'Clinical'
        WHEN v_category = 'referral' AND v_prefix = 'NONCLIN' THEN 'Non-Clinical'
        WHEN v_category = 'referral' THEN 'Referral'
        WHEN v_category = 'Patient Referral' THEN COALESCE(v_raw, 'Patient Referral')
        WHEN v_category = 'walk_in' THEN COALESCE(v_raw, 'Walk-In')
        ELSE 'Other'
    END;

    RETURN jsonb_build_object(
        'category', v_category,
        'label', v_label,
        'detail', v_detail,
        'raw', v_raw
    );
END;
$$;

-- 3. Update patients table using the new derive_client_source function
WITH source_values AS (
    SELECT
        id,
        public.derive_client_source(referral_type, referral_extra_information) AS value
    FROM public.patients
)
UPDATE public.patients p
SET
    client_source_category = source_values.value->>'category',
    client_source_label = source_values.value->>'label',
    client_source_detail = source_values.value->>'detail',
    client_source_raw = source_values.value->>'raw'
FROM source_values
WHERE source_values.id = p.id;

-- 4. Recreate mv_partner_referrals materialized view to handle 'referral' category
DROP MATERIALIZED VIEW IF EXISTS public.mv_partner_referrals CASCADE;

CREATE MATERIALIZED VIEW public.mv_partner_referrals AS
WITH client_partner AS (
    SELECT
        c.patient_id,
        c.location_id,
        c.acquired_month_start,
        c.year_acquired,
        c.month_acquired,
        c.lifetime_spending,
        c.first_visit_revenue,
        c.first_visit_sessions,
        c.client_source_category,
        c.client_source_label,
        c.client_source_detail,
        COALESCE(ref_partner.id, p.source_partner_id) AS partner_id
    FROM public.mv_clients c
    LEFT JOIN public.patients p ON p.id = c.patient_id
    LEFT JOIN public.partners ref_partner
      ON ref_partner.location_id = c.location_id
     AND ref_partner.status <> 'archived'
     AND regexp_replace(upper(trim(coalesce(c.client_source_detail, c.client_source_raw, ''))), '[[:space:]]*-[[:space:]]*', '-', 'g')
       = regexp_replace(upper(trim(coalesce(ref_partner.referral_id, ''))), '[[:space:]]*-[[:space:]]*', '-', 'g')
     AND coalesce(ref_partner.referral_id, '') <> ''
    WHERE c.client_source_category IN ('referral', 'referrals')
)
SELECT
    pt.id AS partner_id,
    cp.location_id,
    pt.referral_id,
    pt.company_name AS partner_name,
    cp.client_source_category,
    cp.client_source_label,
    cp.client_source_detail,
    COALESCE(cp.acquired_month_start, make_date(cp.year_acquired, cp.month_acquired, 1)) AS month,
    cp.year_acquired AS year,
    COALESCE(SUM(cp.lifetime_spending), 0.00) AS referral_revenue,
    COALESCE(SUM(cp.first_visit_revenue), 0.00) AS first_visit_revenue_total,
    COUNT(DISTINCT cp.patient_id) AS referral_patients,
    COALESCE(SUM(cp.first_visit_sessions), 0)::numeric AS referral_sessions,
    COALESCE(SUM(cp.first_visit_sessions), 0)::numeric AS first_visit_sessions_total,
    COALESCE(SUM(cp.first_visit_sessions) / NULLIF(COUNT(DISTINCT cp.patient_id), 0), 0)::numeric AS average_first_visit_sessions
FROM client_partner cp
JOIN public.partners pt ON pt.id = cp.partner_id
WHERE cp.partner_id IS NOT NULL
  AND pt.status <> 'archived'
  AND cp.year_acquired IS NOT NULL
  AND cp.month_acquired BETWEEN 1 AND 12
GROUP BY
    pt.id,
    cp.location_id,
    pt.referral_id,
    pt.company_name,
    cp.client_source_category,
    cp.client_source_label,
    cp.client_source_detail,
    COALESCE(cp.acquired_month_start, make_date(cp.year_acquired, cp.month_acquired, 1)),
    cp.year_acquired;

CREATE UNIQUE INDEX mv_partner_referrals_unique_idx
    ON public.mv_partner_referrals (location_id, partner_id, client_source_label, client_source_detail, month);

CREATE INDEX mv_partner_referrals_channel_idx
    ON public.mv_partner_referrals (location_id, client_source_label, year, month);

-- 5. Refresh all materialized views in public schema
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
