-- 079_package_usages_backlog.sql
-- Import package usage balance exports and expose current operations backlog rows.

CREATE TABLE IF NOT EXISTS public.staging_package_usages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES public.import_logs(id) ON DELETE CASCADE,
    package_usage_id VARCHAR(255),
    package_usage TEXT,
    package_id VARCHAR(255),
    package_name VARCHAR(255),
    package_price VARCHAR(255),
    patient_code VARCHAR(255),
    patient_full_name VARCHAR(255),
    patient_first_name VARCHAR(255),
    patient_last_name VARCHAR(255),
    expired VARCHAR(100),
    package_purchased VARCHAR(255),
    quantity VARCHAR(255),
    used VARCHAR(255),
    remaining VARCHAR(255),
    purchased_at VARCHAR(255),
    transferred_at VARCHAR(255),
    expired_at VARCHAR(255),
    invoice_id_raw VARCHAR(255),
    invoice_number VARCHAR(255),
    appointment_date VARCHAR(255),
    practitioner VARCHAR(255),
    business VARCHAR(255),
    archived VARCHAR(100),
    archived_at VARCHAR(255),
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staging_package_usages_import
    ON public.staging_package_usages (import_log_id);

CREATE TABLE IF NOT EXISTS public.package_usages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
    import_log_id UUID REFERENCES public.import_logs(id) ON DELETE SET NULL,
    package_usage_id VARCHAR(255) NOT NULL,
    package_usage TEXT,
    package_id VARCHAR(255),
    package_name VARCHAR(255) NOT NULL,
    package_price NUMERIC(15, 2),
    patient_code VARCHAR(255) NOT NULL,
    patient_full_name VARCHAR(255) NOT NULL,
    patient_first_name VARCHAR(255),
    patient_last_name VARCHAR(255),
    expired BOOLEAN DEFAULT FALSE NOT NULL,
    package_purchased NUMERIC(15, 2) DEFAULT 0 NOT NULL,
    quantity NUMERIC(15, 2) DEFAULT 0 NOT NULL,
    used NUMERIC(15, 2) DEFAULT 0 NOT NULL,
    remaining NUMERIC(15, 2) DEFAULT 0 NOT NULL,
    purchased_at TIMESTAMP WITH TIME ZONE,
    transferred_at TIMESTAMP WITH TIME ZONE,
    expired_at TIMESTAMP WITH TIME ZONE,
    invoice_id_raw VARCHAR(255),
    invoice_number VARCHAR(255),
    appointment_date TIMESTAMP WITH TIME ZONE,
    practitioner VARCHAR(255),
    business VARCHAR(255) NOT NULL,
    archived BOOLEAN DEFAULT FALSE NOT NULL,
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_package_usages_location_usage UNIQUE (location_id, package_usage_id),
    CONSTRAINT package_usages_balance_check CHECK (abs(quantity - used - remaining) < 0.0001)
);

CREATE INDEX IF NOT EXISTS idx_package_usages_location_business
    ON public.package_usages (location_id, business);
CREATE INDEX IF NOT EXISTS idx_package_usages_patient
    ON public.package_usages (location_id, patient_code);
CREATE INDEX IF NOT EXISTS idx_package_usages_invoice
    ON public.package_usages (location_id, invoice_number);
CREATE INDEX IF NOT EXISTS idx_package_usages_practitioner
    ON public.package_usages (location_id, practitioner);
CREATE INDEX IF NOT EXISTS idx_package_usages_remaining
    ON public.package_usages (location_id, remaining);
CREATE INDEX IF NOT EXISTS idx_package_usages_import
    ON public.package_usages (location_id, import_log_id);

ALTER TABLE public.package_usages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view package usages for their location" ON public.package_usages;
CREATE POLICY "Users can view package usages for their location"
    ON public.package_usages FOR SELECT
    USING (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    );

DROP MATERIALIZED VIEW IF EXISTS public.mv_operations_package_backlog;

CREATE MATERIALIZED VIEW public.mv_operations_package_backlog AS
WITH latest_imports AS (
    SELECT DISTINCT ON (location_id)
        id,
        location_id
    FROM public.import_logs
    WHERE detected_type = 'package_usages'
      AND status = 'committed'::import_status
    ORDER BY location_id, created_at DESC
),
normalized AS (
    SELECT
        pu.*,
        NULLIF(
            trim(
                regexp_replace(
                    regexp_replace(COALESCE(pu.package_usage, ''), '^\([^)]*\)\s*', ''),
                    '\(\s*[0-9]+(\.[0-9]+)?\s+usage\s*\)\s*$',
                    '',
                    'i'
                )
            ),
            ''
        ) AS parsed_service_category
    FROM public.package_usages pu
    JOIN latest_imports li
      ON li.location_id = pu.location_id
     AND li.id = pu.import_log_id
)
SELECT
    n.id AS package_usage_row_id,
    n.location_id,
    COALESCE(NULLIF(n.business, ''), l.name) AS location_name,
    n.package_usage_id,
    n.package_usage,
    n.package_id,
    n.package_name,
    COALESCE(n.parsed_service_category, NULLIF(n.package_name, ''), 'Unassigned') AS service_category,
    n.patient_code,
    n.patient_full_name,
    n.patient_first_name,
    n.patient_last_name,
    n.invoice_id_raw,
    n.invoice_number,
    n.package_purchased,
    n.quantity AS sessions_total,
    n.used AS sessions_used,
    n.remaining AS sessions_available,
    n.purchased_at,
    n.appointment_date,
    n.practitioner,
    n.business,
    n.expired,
    n.archived,
    n.archived_at,
    n.updated_at
FROM normalized n
LEFT JOIN public.locations l ON l.id = n.location_id;

CREATE UNIQUE INDEX mv_operations_package_backlog_unique_idx
    ON public.mv_operations_package_backlog (package_usage_row_id);
CREATE INDEX mv_operations_package_backlog_filter_idx
    ON public.mv_operations_package_backlog (location_id, service_category, practitioner, sessions_available);
CREATE INDEX mv_operations_package_backlog_search_idx
    ON public.mv_operations_package_backlog (location_id, patient_code, invoice_number);

CREATE OR REPLACE FUNCTION public.refresh_analytics_views()
RETURNS VOID SECURITY DEFINER AS $$
BEGIN
    IF to_regclass('public.mv_invoice_item_analytics_all') IS NOT NULL THEN
        REFRESH MATERIALIZED VIEW public.mv_invoice_item_analytics_all;
    END IF;
    REFRESH MATERIALIZED VIEW public.mv_invoice_item_analytics;
    REFRESH MATERIALIZED VIEW public.mv_sales_sessions_daily;
    REFRESH MATERIALIZED VIEW public.mv_clients;
    REFRESH MATERIALIZED VIEW public.mv_partner_referrals;
    REFRESH MATERIALIZED VIEW public.mv_daily_summary;
    REFRESH MATERIALIZED VIEW public.mv_employee_summary;
    REFRESH MATERIALIZED VIEW public.mv_employee_performance;
    REFRESH MATERIALIZED VIEW public.mv_appointments_analytics;
    IF to_regclass('public.mv_operations_package_backlog') IS NOT NULL THEN
        REFRESH MATERIALIZED VIEW public.mv_operations_package_backlog;
    END IF;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.commit_import(p_import_log_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_status import_status;
    v_detected_type VARCHAR(100);
    v_location_id UUID;
    v_row_count INT;
BEGIN
    SELECT status, detected_type, location_id, row_count
    INTO v_status, v_detected_type, v_location_id, v_row_count
    FROM public.import_logs
    WHERE id = p_import_log_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Import log session with ID % not found.', p_import_log_id;
    END IF;

    IF v_status <> 'validated'::import_status THEN
        RAISE EXCEPTION 'Import session must be in "validated" status before committing. Current status is "%".', v_status;
    END IF;

    IF v_detected_type = 'package_usages' THEN
        INSERT INTO public.package_usages (
            location_id,
            import_log_id,
            package_usage_id,
            package_usage,
            package_id,
            package_name,
            package_price,
            patient_code,
            patient_full_name,
            patient_first_name,
            patient_last_name,
            expired,
            package_purchased,
            quantity,
            used,
            remaining,
            purchased_at,
            transferred_at,
            expired_at,
            invoice_id_raw,
            invoice_number,
            appointment_date,
            practitioner,
            business,
            archived,
            archived_at,
            updated_at
        )
        SELECT
            spu.location_id,
            p_import_log_id,
            trim(spu.package_usage_id),
            NULLIF(trim(spu.package_usage), ''),
            NULLIF(trim(spu.package_id), ''),
            trim(spu.package_name),
            NULLIF(spu.package_price, '')::numeric,
            trim(spu.patient_code),
            trim(spu.patient_full_name),
            NULLIF(trim(spu.patient_first_name), ''),
            NULLIF(trim(spu.patient_last_name), ''),
            lower(trim(coalesce(spu.expired, ''))) IN ('true', 't', 'yes', 'y', '1', 'expired'),
            COALESCE(NULLIF(spu.package_purchased, '')::numeric, 0),
            COALESCE(NULLIF(spu.quantity, '')::numeric, 0),
            COALESCE(NULLIF(spu.used, '')::numeric, 0),
            COALESCE(NULLIF(spu.remaining, '')::numeric, 0),
            CASE WHEN lower(trim(coalesce(spu.purchased_at, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.purchased_at::timestamp with time zone END,
            CASE WHEN lower(trim(coalesce(spu.transferred_at, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.transferred_at::timestamp with time zone END,
            CASE WHEN lower(trim(coalesce(spu.expired_at, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.expired_at::timestamp with time zone END,
            NULLIF(trim(spu.invoice_id_raw), ''),
            NULLIF(trim(spu.invoice_number), ''),
            CASE WHEN lower(trim(coalesce(spu.appointment_date, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.appointment_date::timestamp with time zone END,
            NULLIF(trim(spu.practitioner), ''),
            trim(spu.business),
            lower(trim(coalesce(spu.archived, ''))) IN ('true', 't', 'yes', 'y', '1', 'archived'),
            CASE WHEN lower(trim(coalesce(spu.archived_at, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.archived_at::timestamp with time zone END,
            now()
        FROM public.staging_package_usages spu
        WHERE spu.import_log_id = p_import_log_id
          AND spu.is_valid = TRUE
        ON CONFLICT (location_id, package_usage_id) DO UPDATE
        SET
            import_log_id = EXCLUDED.import_log_id,
            package_usage = EXCLUDED.package_usage,
            package_id = EXCLUDED.package_id,
            package_name = EXCLUDED.package_name,
            package_price = EXCLUDED.package_price,
            patient_code = EXCLUDED.patient_code,
            patient_full_name = EXCLUDED.patient_full_name,
            patient_first_name = EXCLUDED.patient_first_name,
            patient_last_name = EXCLUDED.patient_last_name,
            expired = EXCLUDED.expired,
            package_purchased = EXCLUDED.package_purchased,
            quantity = EXCLUDED.quantity,
            used = EXCLUDED.used,
            remaining = EXCLUDED.remaining,
            purchased_at = EXCLUDED.purchased_at,
            transferred_at = EXCLUDED.transferred_at,
            expired_at = EXCLUDED.expired_at,
            invoice_id_raw = EXCLUDED.invoice_id_raw,
            invoice_number = EXCLUDED.invoice_number,
            appointment_date = EXCLUDED.appointment_date,
            practitioner = EXCLUDED.practitioner,
            business = EXCLUDED.business,
            archived = EXCLUDED.archived,
            archived_at = EXCLUDED.archived_at,
            updated_at = EXCLUDED.updated_at;

        DELETE FROM public.staging_package_usages WHERE import_log_id = p_import_log_id;

        UPDATE public.import_logs
        SET status = 'committed'
        WHERE id = p_import_log_id;

        PERFORM public.refresh_analytics_views();
        RETURN;
    END IF;

    IF v_detected_type <> 'patients' THEN
        PERFORM public.commit_import_without_patient_archive(p_import_log_id);
        RETURN;
    END IF;

    INSERT INTO public.patients (
        location_id,
        patient_code,
        patient_no,
        first_name,
        last_name,
        date_of_birth,
        gender,
        source_partner_id,
        patient_acquired_at,
        referral_type,
        referral_extra_information,
        referring_doctor,
        archived,
        archived_at,
        created_at
    )
    SELECT
        sp.location_id,
        COALESCE(NULLIF(sp.patient_code, ''), NULLIF(sp.patient_no, '')),
        NULLIF(sp.patient_no, ''),
        sp.first_name,
        sp.last_name,
        NULLIF(sp.date_of_birth, '')::date,
        sp.gender,
        COALESCE(pm.partner_id, p.id) AS source_partner_id,
        NULLIF(sp.patient_acquired_at, '')::timestamp with time zone,
        sp.referral_type,
        sp.referral_extra_information,
        sp.referring_doctor,
        lower(trim(coalesce(sp.archived, ''))) = 'archived' AS archived,
        CASE
            WHEN lower(trim(coalesce(sp.archived, ''))) = 'archived'
                THEN COALESCE(NULLIF(sp.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
            ELSE NULL
        END AS archived_at,
        now()
    FROM public.staging_patients sp
    LEFT JOIN public.partner_mapping pm ON pm.location_id = sp.location_id AND lower(trim(pm.erp_partner_name)) = lower(trim(sp.source_partner_name))
    LEFT JOIN public.partners p ON p.location_id = sp.location_id AND lower(trim(p.company_name)) = lower(trim(sp.source_partner_name))
    WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
    ON CONFLICT (location_id, patient_code) DO UPDATE
    SET
        first_name = EXCLUDED.first_name,
        patient_no = EXCLUDED.patient_no,
        last_name = EXCLUDED.last_name,
        date_of_birth = EXCLUDED.date_of_birth,
        gender = EXCLUDED.gender,
        source_partner_id = EXCLUDED.source_partner_id,
        patient_acquired_at = COALESCE(EXCLUDED.patient_acquired_at, patients.patient_acquired_at),
        referral_type = EXCLUDED.referral_type,
        referral_extra_information = EXCLUDED.referral_extra_information,
        referring_doctor = EXCLUDED.referring_doctor,
        archived = EXCLUDED.archived,
        archived_at = EXCLUDED.archived_at;

    DELETE FROM public.staging_patients WHERE import_log_id = p_import_log_id;

    UPDATE public.import_logs
    SET status = 'committed'
    WHERE id = p_import_log_id;

    PERFORM public.refresh_analytics_views();
END;
$$;

SELECT public.refresh_analytics_views();
