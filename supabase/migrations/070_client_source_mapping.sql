-- Move patient client source derivation rules into a configurable mapping table.

CREATE TABLE IF NOT EXISTS public.client_source_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    referral_type TEXT,
    referral_extra_information TEXT,
    applies_to_category TEXT,
    match_scope TEXT NOT NULL DEFAULT 'referral_type'
        CHECK (match_scope IN ('referral_type', 'extra_information')),
    match_type TEXT NOT NULL DEFAULT 'exact'
        CHECK (match_type IN ('exact', 'prefix')),
    client_source_category TEXT NOT NULL,
    client_source_label TEXT NOT NULL,
    client_source_detail TEXT,
    client_source_raw TEXT,
    label_rule TEXT NOT NULL DEFAULT 'static'
        CHECK (label_rule IN ('static', 'raw', 'second_part', 'prefix_title')),
    detail_rule TEXT NOT NULL DEFAULT 'static'
        CHECK (detail_rule IN ('static', 'raw', 'none')),
    priority INTEGER NOT NULL DEFAULT 100,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS client_source_mapping_referral_type_idx
    ON public.client_source_mapping (referral_type)
    WHERE match_scope = 'referral_type' AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS client_source_mapping_extra_information_idx
    ON public.client_source_mapping (referral_extra_information, applies_to_category)
    WHERE match_scope = 'extra_information' AND is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS client_source_mapping_rule_key_idx
    ON public.client_source_mapping (
        match_scope,
        match_type,
        COALESCE(referral_type, ''),
        COALESCE(referral_extra_information, ''),
        COALESCE(applies_to_category, '')
    );

CREATE OR REPLACE FUNCTION public.set_client_source_mapping_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_client_source_mapping_updated_at_trigger ON public.client_source_mapping;
CREATE TRIGGER set_client_source_mapping_updated_at_trigger
    BEFORE UPDATE ON public.client_source_mapping
    FOR EACH ROW
    EXECUTE FUNCTION public.set_client_source_mapping_updated_at();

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
    ('1061', NULL, NULL, 'referral_type', 'exact', 'social_media', 'Facebook', NULL, NULL, 'static', 'none', 10, TRUE),
    ('1062', NULL, NULL, 'referral_type', 'exact', 'marketing', 'Google Search', NULL, NULL, 'static', 'none', 10, TRUE),
    ('1138', NULL, NULL, 'referral_type', 'exact', 'referrals', 'Referral', NULL, NULL, 'static', 'none', 10, TRUE),
    ('1139', NULL, NULL, 'referral_type', 'exact', 'referrals', 'Referral', NULL, NULL, 'static', 'none', 10, TRUE),
    ('3616', NULL, NULL, 'referral_type', 'exact', 'social_media', 'Social Media', NULL, NULL, 'static', 'none', 10, TRUE),
    ('3676', NULL, NULL, 'referral_type', 'exact', 'marketing', 'Marketing', NULL, NULL, 'static', 'none', 10, TRUE),
    ('3677', NULL, NULL, 'referral_type', 'exact', 'referrals', 'Referral', NULL, NULL, 'static', 'none', 10, TRUE),
    ('1140', NULL, NULL, 'referral_type', 'exact', 'walk_in', 'Walk-In', NULL, NULL, 'static', 'none', 10, TRUE),
    (NULL, 'CLIN', 'referrals', 'extra_information', 'prefix', 'referrals', 'Clinical', NULL, NULL, 'static', 'raw', 20, TRUE),
    (NULL, 'NONCLIN', 'referrals', 'extra_information', 'prefix', 'referrals', 'Non-Clinical', NULL, NULL, 'static', 'raw', 20, TRUE),
    (NULL, 'MARKETING', 'marketing', 'extra_information', 'prefix', 'marketing', 'Marketing', NULL, NULL, 'second_part', 'raw', 20, TRUE),
    (NULL, 'FACEBOOK', 'social_media', 'extra_information', 'prefix', 'social_media', 'Facebook', NULL, NULL, 'prefix_title', 'none', 20, TRUE),
    (NULL, 'INSTAGRAM', 'social_media', 'extra_information', 'prefix', 'social_media', 'Instagram', NULL, NULL, 'prefix_title', 'none', 20, TRUE),
    (NULL, 'TIKTOK', 'social_media', 'extra_information', 'prefix', 'social_media', 'TikTok', NULL, NULL, 'static', 'none', 20, TRUE),
    (NULL, 'YOUTUBE', 'social_media', 'extra_information', 'prefix', 'social_media', 'YouTube', NULL, NULL, 'static', 'none', 20, TRUE),
    (NULL, 'LINKEDIN', 'social_media', 'extra_information', 'prefix', 'social_media', 'LinkedIn', NULL, NULL, 'static', 'none', 20, TRUE),
    (NULL, 'PATIENT', 'patients', 'extra_information', 'prefix', 'patients', 'Patient Referral', NULL, NULL, 'static', 'raw', 20, TRUE),
    (NULL, 'PATIENTS', 'patients', 'extra_information', 'prefix', 'patients', 'Patient Referral', NULL, NULL, 'static', 'raw', 20, TRUE)
ON CONFLICT DO NOTHING;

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
    v_second_part TEXT;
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
        v_second_part := NULLIF(trim(v_parts[2]), '');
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

            v_label := CASE v_extra_rule.label_rule
                WHEN 'raw' THEN v_raw
                WHEN 'second_part' THEN COALESCE(v_second_part, v_extra_rule.client_source_label)
                WHEN 'prefix_title' THEN initcap(lower(v_prefix))
                ELSE v_extra_rule.client_source_label
            END;

            v_detail := CASE v_extra_rule.detail_rule
                WHEN 'raw' THEN v_normalized_raw
                WHEN 'none' THEN NULL
                ELSE v_extra_rule.client_source_detail
            END;
        ELSIF v_category = 'social_media' THEN
            v_label := v_raw;
            v_detail := NULL;
        ELSIF v_category = 'walk_in' THEN
            v_label := v_raw;
            v_detail := NULL;
        ELSIF v_category = 'marketing' THEN
            v_label := v_raw;
            v_detail := v_normalized_raw;
        ELSIF v_category = 'referrals' THEN
            v_detail := v_normalized_raw;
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
    v_source := public.derive_client_source(NEW.referral_type, NEW.referral_extra_information);
    NEW.client_source_category := v_source->>'category';
    NEW.client_source_label := v_source->>'label';
    NEW.client_source_detail := v_source->>'detail';
    NEW.client_source_raw := v_source->>'raw';
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_patient_client_source_fields_trigger ON public.patients;
CREATE TRIGGER set_patient_client_source_fields_trigger
    BEFORE INSERT OR UPDATE OF referral_type, referral_extra_information
    ON public.patients
    FOR EACH ROW
    EXECUTE FUNCTION public.set_patient_client_source_fields();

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
