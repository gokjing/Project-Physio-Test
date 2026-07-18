-- Simplify client source mapping to referral-type rows only.

DELETE FROM public.client_source_mapping
WHERE match_scope = 'extra_information'
   OR (
       match_scope = 'referral_type'
       AND referral_type IN ('1061', '1062', '1138', '1139', '3312')
   );

WITH seed_rules (
    referral_type,
    client_source_category,
    client_source_label,
    detail_rule
) AS (
    VALUES
    ('3616', 'social_media', 'Social Media', 'raw'),
    ('3676', 'marketing', 'Marketing', 'raw'),
    ('3677', 'referrals', 'Referral', 'raw'),
    ('Patient', 'Patient Referral', 'Patient Referral', 'raw'),
    ('1140', 'walk_in', 'Walk-In', 'raw')
)
INSERT INTO public.client_source_mapping (
    referral_type,
    referral_extra_information,
    applies_to_category,
    match_scope,
    match_type,
    client_source_category,
    client_source_label,
    client_source_detail,
    client_source_raw,
    label_rule,
    detail_rule,
    priority,
    is_active
)
SELECT
    referral_type,
    NULL,
    NULL,
    'referral_type',
    'exact',
    client_source_category,
    client_source_label,
    NULL,
    NULL,
    'static',
    detail_rule,
    10,
    TRUE
FROM seed_rules
ON CONFLICT DO NOTHING;

UPDATE public.client_source_mapping m
SET
    referral_extra_information = NULL,
    applies_to_category = NULL,
    match_scope = 'referral_type',
    match_type = 'exact',
    client_source_category = s.client_source_category,
    client_source_label = s.client_source_label,
    client_source_detail = NULL,
    client_source_raw = NULL,
    label_rule = 'static',
    detail_rule = s.detail_rule,
    priority = 10,
    is_active = TRUE,
    updated_at = timezone('utc'::text, now())
FROM (
    VALUES
    ('3616', 'social_media', 'Social Media', 'raw'),
    ('3676', 'marketing', 'Marketing', 'raw'),
    ('3677', 'referrals', 'Referral', 'raw'),
    ('Patient', 'Patient Referral', 'Patient Referral', 'raw'),
    ('1140', 'walk_in', 'Walk-In', 'raw')
) AS s(referral_type, client_source_category, client_source_label, detail_rule)
WHERE m.referral_type = s.referral_type;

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
        v_detail := v_raw;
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
    END IF;

    v_label := CASE
        WHEN v_category = 'social_media' THEN COALESCE(v_raw, 'Social Media')
        WHEN v_category = 'marketing' THEN 'Marketing'
        WHEN v_category = 'referrals' AND v_prefix = 'CLIN' THEN 'Clinical'
        WHEN v_category = 'referrals' AND v_prefix = 'NONCLIN' THEN 'Non-Clinical'
        WHEN v_category = 'referrals' THEN 'Referral'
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

UPDATE public.patients
SET
    referral_type = CASE referral_type
        WHEN '1061' THEN '3616'
        WHEN '1062' THEN '3616'
        WHEN '1138' THEN '3677'
        WHEN '1139' THEN '3677'
        WHEN '3312' THEN 'Patient'
        ELSE referral_type
    END,
    referral_extra_information = CASE referral_type
        WHEN '1061' THEN 'Facebook'
        WHEN '1062' THEN 'Google Search'
        WHEN '1138' THEN 'CLIN-001'
        WHEN '1139' THEN 'CLIN-002'
        ELSE referral_extra_information
    END
WHERE referral_type IN ('1061', '1062', '1138', '1139', '3312');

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

DO $$
BEGIN
    IF to_regclass('public.mv_invoice_item_analytics') IS NOT NULL THEN
        REFRESH MATERIALIZED VIEW public.mv_invoice_item_analytics;
    END IF;
    IF to_regclass('public.mv_clients') IS NOT NULL THEN
        REFRESH MATERIALIZED VIEW public.mv_clients;
    END IF;
    IF to_regclass('public.mv_partner_referrals') IS NOT NULL THEN
        REFRESH MATERIALIZED VIEW public.mv_partner_referrals;
    END IF;
    IF to_regclass('public.mv_appointments_analytics') IS NOT NULL THEN
        REFRESH MATERIALIZED VIEW public.mv_appointments_analytics;
    END IF;
END;
$$;
