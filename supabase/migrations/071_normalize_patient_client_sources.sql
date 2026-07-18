-- Normalize legacy patient referral codes and finalize client source derivation rules.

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
VALUES
    ('3616', NULL, NULL, 'referral_type', 'exact', 'social_media', 'Social Media', NULL, NULL, 'static', 'raw', 10, TRUE),
    ('3676', NULL, NULL, 'referral_type', 'exact', 'marketing', 'Marketing', NULL, NULL, 'static', 'raw', 10, TRUE),
    ('3677', NULL, NULL, 'referral_type', 'exact', 'referrals', 'Referral', NULL, NULL, 'static', 'raw', 10, TRUE),
    ('Patient', NULL, NULL, 'referral_type', 'exact', 'Patient Referral', 'Patient Referral', NULL, NULL, 'static', 'raw', 10, TRUE)
ON CONFLICT DO NOTHING;

UPDATE public.client_source_mapping
SET
    client_source_category = CASE referral_type
        WHEN '3616' THEN 'social_media'
        WHEN '3676' THEN 'marketing'
        WHEN '3677' THEN 'referrals'
        WHEN 'Patient' THEN 'Patient Referral'
        ELSE client_source_category
    END,
    client_source_label = CASE referral_type
        WHEN '3616' THEN 'Social Media'
        WHEN '3676' THEN 'Marketing'
        WHEN '3677' THEN 'Referral'
        WHEN 'Patient' THEN 'Patient Referral'
        ELSE client_source_label
    END,
    client_source_detail = NULL,
    client_source_raw = NULL,
    label_rule = 'static',
    detail_rule = 'raw',
    priority = 10,
    is_active = TRUE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'referral_type'
  AND referral_type IN ('3616', '3676', '3677', 'Patient');

UPDATE public.client_source_mapping
SET
    is_active = FALSE,
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'referral_type'
  AND referral_type IN ('1061', '1062', '1138', '1139', '3312');

UPDATE public.client_source_mapping
SET
    client_source_category = 'Patient Referral',
    client_source_label = 'Patient Referral',
    detail_rule = 'raw',
    updated_at = timezone('utc'::text, now())
WHERE match_scope = 'extra_information'
  AND referral_extra_information IN ('PATIENT', 'PATIENTS');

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
                WHEN v_category IN ('referrals', 'marketing', 'social_media', 'Patient Referral') THEN v_normalized_raw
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
                WHEN v_category IN ('referrals', 'marketing', 'social_media', 'Patient Referral') THEN v_normalized_raw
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

CREATE OR REPLACE FUNCTION public.set_patient_client_source_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_source jsonb;
BEGIN
    IF NEW.referral_type = '1061' THEN
        NEW.referral_type := '3616';
        NEW.referral_extra_information := 'Facebook';
    ELSIF NEW.referral_type = '1062' THEN
        NEW.referral_type := '3616';
        NEW.referral_extra_information := 'Google Search';
    ELSIF NEW.referral_type = '1138' THEN
        NEW.referral_type := '3677';
        NEW.referral_extra_information := 'CLIN-001';
    ELSIF NEW.referral_type = '1139' THEN
        NEW.referral_type := '3677';
        NEW.referral_extra_information := 'CLIN-002';
    ELSIF NEW.referral_type = '3312' THEN
        NEW.referral_type := 'Patient';
    END IF;

    v_source := public.derive_client_source(NEW.referral_type, NEW.referral_extra_information);
    NEW.client_source_category := v_source->>'category';
    NEW.client_source_label := v_source->>'label';
    NEW.client_source_detail := v_source->>'detail';
    NEW.client_source_raw := v_source->>'raw';
    RETURN NEW;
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
