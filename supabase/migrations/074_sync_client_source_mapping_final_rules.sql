-- Sync client_source_mapping with the final source normalization rules.

DELETE FROM public.client_source_mapping
WHERE match_scope = 'extra_information'
  AND referral_extra_information IN ('PATIENT', 'PATIENTS')
  AND COALESCE(applies_to_category, '') <> 'Patient Referral';

WITH seed_rules (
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
) AS (
    VALUES
    ('3616', NULL, NULL, 'referral_type', 'exact', 'social_media', 'Social Media', NULL, NULL, 'static', 'raw', 10, TRUE),
    ('3676', NULL, NULL, 'referral_type', 'exact', 'marketing', 'Marketing', NULL, NULL, 'static', 'raw', 10, TRUE),
    ('3677', NULL, NULL, 'referral_type', 'exact', 'referrals', 'Referral', NULL, NULL, 'static', 'raw', 10, TRUE),
    ('Patient', NULL, NULL, 'referral_type', 'exact', 'Patient Referral', 'Patient Referral', NULL, NULL, 'static', 'raw', 10, TRUE),
    ('1140', NULL, NULL, 'referral_type', 'exact', 'walk_in', 'Walk-In', NULL, NULL, 'static', 'none', 10, TRUE),
    (NULL, 'CLIN', 'referrals', 'extra_information', 'prefix', 'referrals', 'Clinical', NULL, NULL, 'static', 'raw', 20, TRUE),
    (NULL, 'NONCLIN', 'referrals', 'extra_information', 'prefix', 'referrals', 'Non-Clinical', NULL, NULL, 'static', 'raw', 20, TRUE),
    (NULL, 'MARKETING', 'marketing', 'extra_information', 'prefix', 'marketing', 'Marketing', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'FACEBOOK', 'social_media', 'extra_information', 'prefix', 'social_media', 'Facebook', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'INSTAGRAM', 'social_media', 'extra_information', 'prefix', 'social_media', 'Instagram', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'TIKTOK', 'social_media', 'extra_information', 'prefix', 'social_media', 'TikTok', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'THREADS', 'social_media', 'extra_information', 'prefix', 'social_media', 'Threads', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'WEBSITE', 'social_media', 'extra_information', 'prefix', 'social_media', 'Website', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'GOOGLE SEARCH', 'social_media', 'extra_information', 'prefix', 'social_media', 'Google Search', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'WHATSAPP', 'social_media', 'extra_information', 'prefix', 'social_media', 'WhatsApp', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'LINKEDIN', 'social_media', 'extra_information', 'prefix', 'social_media', 'LinkedIn', NULL, NULL, 'raw', 'raw', 20, TRUE),
    (NULL, 'PATIENT', 'Patient Referral', 'extra_information', 'prefix', 'Patient Referral', 'Patient Referral', NULL, NULL, 'static', 'raw', 20, TRUE),
    (NULL, 'PATIENTS', 'Patient Referral', 'extra_information', 'prefix', 'Patient Referral', 'Patient Referral', NULL, NULL, 'static', 'raw', 20, TRUE)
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
FROM seed_rules s
WHERE NOT EXISTS (
    SELECT 1
    FROM public.client_source_mapping existing
    WHERE existing.match_scope = s.match_scope
      AND existing.match_type = s.match_type
      AND COALESCE(existing.referral_type, '') = COALESCE(s.referral_type, '')
      AND COALESCE(existing.referral_extra_information, '') = COALESCE(s.referral_extra_information, '')
      AND COALESCE(existing.applies_to_category, '') = COALESCE(s.applies_to_category, '')
);

UPDATE public.client_source_mapping
SET
    client_source_category = CASE referral_type
        WHEN '3616' THEN 'social_media'
        WHEN '3676' THEN 'marketing'
        WHEN '3677' THEN 'referrals'
        WHEN 'Patient' THEN 'Patient Referral'
        WHEN '1140' THEN 'walk_in'
        ELSE client_source_category
    END,
    client_source_label = CASE referral_type
        WHEN '3616' THEN 'Social Media'
        WHEN '3676' THEN 'Marketing'
        WHEN '3677' THEN 'Referral'
        WHEN 'Patient' THEN 'Patient Referral'
        WHEN '1140' THEN 'Walk-In'
        ELSE client_source_label
    END,
    client_source_detail = NULL,
    client_source_raw = NULL,
    label_rule = 'static',
    detail_rule = CASE WHEN referral_type = '1140' THEN 'none' ELSE 'raw' END,
    priority = 10,
    is_active = TRUE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'referral_type'
  AND referral_type IN ('3616', '3676', '3677', 'Patient', '1140');

UPDATE public.client_source_mapping
SET
    is_active = FALSE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'referral_type'
  AND referral_type IN ('1061', '1062', '1138', '1139', '3312');

UPDATE public.client_source_mapping
SET
    applies_to_category = 'referrals',
    client_source_category = 'referrals',
    client_source_label = CASE referral_extra_information
        WHEN 'CLIN' THEN 'Clinical'
        WHEN 'NONCLIN' THEN 'Non-Clinical'
        ELSE client_source_label
    END,
    label_rule = 'static',
    detail_rule = 'raw',
    priority = 20,
    is_active = TRUE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'extra_information'
  AND referral_extra_information IN ('CLIN', 'NONCLIN');

UPDATE public.client_source_mapping
SET
    applies_to_category = 'marketing',
    client_source_category = 'marketing',
    label_rule = 'raw',
    detail_rule = 'raw',
    priority = 20,
    is_active = TRUE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'extra_information'
  AND referral_extra_information = 'MARKETING';

UPDATE public.client_source_mapping
SET
    applies_to_category = 'social_media',
    client_source_category = 'social_media',
    label_rule = 'raw',
    detail_rule = 'raw',
    priority = 20,
    is_active = TRUE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'extra_information'
  AND referral_extra_information IN ('TIKTOK', 'INSTAGRAM', 'FACEBOOK', 'THREADS', 'WEBSITE', 'GOOGLE SEARCH', 'WHATSAPP', 'LINKEDIN');

UPDATE public.client_source_mapping
SET
    is_active = FALSE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'extra_information'
  AND applies_to_category = 'social_media'
  AND referral_extra_information NOT IN ('TIKTOK', 'INSTAGRAM', 'FACEBOOK', 'THREADS', 'WEBSITE', 'GOOGLE SEARCH', 'WHATSAPP', 'LINKEDIN');

UPDATE public.client_source_mapping
SET
    applies_to_category = 'Patient Referral',
    client_source_category = 'Patient Referral',
    client_source_label = 'Patient Referral',
    label_rule = 'static',
    detail_rule = 'raw',
    priority = 20,
    is_active = TRUE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'extra_information'
  AND referral_extra_information IN ('PATIENT', 'PATIENTS');

UPDATE public.client_source_mapping
SET
    is_active = FALSE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'extra_information'
  AND referral_type IS NOT NULL;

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
    v_extra_rule public.client_source_mapping%ROWTYPE;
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
        v_label := v_type_rule.client_source_label;
        v_detail := v_type_rule.client_source_detail;
    END IF;

    IF v_raw IS NOT NULL THEN
        SELECT *
        INTO v_extra_rule
        FROM public.client_source_mapping
        WHERE is_active = TRUE
          AND match_scope = 'extra_information'
          AND (
              applies_to_category IS NULL
              OR applies_to_category = v_category
              OR v_category = 'other'
          )
          AND (
              (match_type = 'exact' AND upper(trim(referral_extra_information)) = upper(trim(v_normalized_raw)))
              OR (match_type = 'prefix' AND upper(trim(referral_extra_information)) = v_prefix)
          )
        ORDER BY
            CASE WHEN applies_to_category = v_category THEN 0 ELSE 1 END,
            priority,
            created_at
        LIMIT 1;

        IF FOUND THEN
            IF v_category = 'other' THEN
                v_category := v_extra_rule.client_source_category;
            END IF;

            v_label := CASE
                WHEN v_category = 'referrals' AND v_prefix IN ('CLIN', 'NONCLIN') THEN v_extra_rule.client_source_label
                WHEN v_category = 'Patient Referral' THEN 'Patient Referral'
                WHEN v_category IN ('social_media', 'marketing') THEN v_raw
                WHEN v_category = 'walk_in' THEN 'Walk-In'
                WHEN v_category = 'other' THEN 'Other'
                ELSE v_extra_rule.client_source_label
            END;

            v_detail := CASE
                WHEN v_category IN ('referrals', 'marketing', 'social_media', 'Patient Referral') THEN v_raw
                ELSE NULL
            END;
        ELSE
            v_label := CASE
                WHEN v_category IN ('social_media', 'marketing') THEN v_raw
                WHEN v_category = 'Patient Referral' THEN 'Patient Referral'
                WHEN v_category = 'walk_in' THEN 'Walk-In'
                WHEN v_category = 'other' THEN 'Other'
                ELSE v_label
            END;

            v_detail := CASE
                WHEN v_category IN ('referrals', 'marketing', 'social_media', 'Patient Referral') THEN v_raw
                ELSE NULL
            END;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'category', v_category,
        'label', v_label,
        'detail', v_detail,
        'raw', v_raw
    );
END;
$$;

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
