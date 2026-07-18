-- Add patient archive support and carry archived status through patient imports.

ALTER TABLE public.patients
    ADD COLUMN IF NOT EXISTS patient_no VARCHAR(255),
    ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.staging_patients
    ADD COLUMN IF NOT EXISTS patient_no VARCHAR(255),
    ADD COLUMN IF NOT EXISTS archived VARCHAR(100),
    ADD COLUMN IF NOT EXISTS archived_at VARCHAR(255);

UPDATE public.patients
SET archived = FALSE
WHERE archived IS NULL;

WITH archived_patients(patient_code, archived_at_text) AS (
    VALUES
        ('100061', '29/12/2023 16:50'),
        ('100586', '04/01/2024 16:44'),
        ('119408', '19/03/2024 13:39'),
        ('125291', '24/06/2025 13:07'),
        ('132307', '13/08/2024 17:23'),
        ('132440', '21/11/2025 10:42'),
        ('205423', '03/10/2024 12:56'),
        ('300815', '02/01/2025 13:01'),
        ('305378', '20/01/2025 16:42'),
        ('309018', '29/04/2025 16:30'),
        ('318015', '29/04/2025 15:42'),
        ('58789', '24/09/2024 11:23'),
        ('59627', '15/07/2023 09:03'),
        ('60500', '14/07/2023 22:52'),
        ('60503', '14/07/2023 22:51'),
        ('60667', '15/07/2023 09:03'),
        ('64198', '17/08/2023 08:58'),
        ('64244', '05/08/2023 10:24'),
        ('68480', '29/08/2023 12:59'),
        ('70925', '20/09/2023 13:41'),
        ('762152', '26/11/2025 10:15'),
        ('763005', '28/11/2025 11:18'),
        ('78652', '06/10/2023 14:50'),
        ('805634', '26/02/2026 09:13'),
        ('978048', '22/05/2026 15:54'),
        ('984199', '26/05/2026 12:22'),
        ('994879', '12/06/2026 13:34:52'),
        ('727', NULL),
        ('746', NULL),
        ('747', NULL)
)
UPDATE public.patients p
SET
    archived = TRUE,
    archived_at = CASE
        WHEN archived_patients.archived_at_text IS NULL
            THEN timezone('utc'::text, now())
        WHEN archived_patients.archived_at_text ~ '^\d{1,2}/\d{1,2}/\d{4} \d{1,2}:\d{2}:\d{2}$'
            THEN to_timestamp(archived_patients.archived_at_text, 'DD/MM/YYYY HH24:MI:SS')
        ELSE to_timestamp(archived_patients.archived_at_text, 'DD/MM/YYYY HH24:MI')
    END
FROM archived_patients
WHERE lower(trim(p.patient_code)) = lower(trim(archived_patients.patient_code))
   OR lower(trim(coalesce(p.patient_no, ''))) = lower(trim(archived_patients.patient_code));

DROP MATERIALIZED VIEW IF EXISTS public.mv_partner_referrals;
DROP MATERIALIZED VIEW IF EXISTS public.mv_clients;
DROP MATERIALIZED VIEW IF EXISTS public.mv_sales_sessions_daily;

DO $$
BEGIN
    IF to_regclass('public.mv_invoice_item_analytics_all') IS NULL
       AND to_regclass('public.mv_invoice_item_analytics') IS NOT NULL THEN
        ALTER MATERIALIZED VIEW public.mv_invoice_item_analytics RENAME TO mv_invoice_item_analytics_all;
    END IF;
END;
$$;

DROP MATERIALIZED VIEW IF EXISTS public.mv_invoice_item_analytics;

CREATE MATERIALIZED VIEW public.mv_invoice_item_analytics AS
SELECT a.*
FROM public.mv_invoice_item_analytics_all a
JOIN public.patients p ON p.id = a.patient_id
WHERE COALESCE(p.archived, FALSE) = FALSE
  AND p.archived_at IS NULL;

CREATE UNIQUE INDEX mv_invoice_item_analytics_active_unique_idx
    ON public.mv_invoice_item_analytics (invoice_item_id);
CREATE INDEX mv_invoice_item_analytics_active_filter_idx
    ON public.mv_invoice_item_analytics (location_id, invoice_date, analytics_category, service_type, service_category, package_type);
CREATE INDEX mv_invoice_item_analytics_active_client_source_idx
    ON public.mv_invoice_item_analytics (location_id, client_source_category, client_source_label);

CREATE MATERIALIZED VIEW public.mv_sales_sessions_daily AS
WITH overall_revenue AS (
    SELECT
        invoice_date AS date,
        location_id,
        COALESCE(SUM(payments_applied), 0.00) AS revenue
    FROM public.mv_invoice_item_analytics
    GROUP BY invoice_date, location_id
),
item_metrics AS (
    SELECT
        invoice_date AS date,
        location_id,
        analytics_category,
        service_category,
        COALESCE(SUM(payments_applied), 0.00) AS revenue,
        COALESCE(SUM(sessions_sold), 0) AS sessions_sold
    FROM public.mv_invoice_item_analytics
    GROUP BY invoice_date, location_id, analytics_category, service_category
),
overall_sessions AS (
    SELECT
        invoice_date AS date,
        location_id,
        COALESCE(SUM(sessions_sold), 0) AS sessions_sold
    FROM public.mv_invoice_item_analytics
    WHERE analytics_category = 'service'
    GROUP BY invoice_date, location_id
)
SELECT
    r.date,
    r.location_id,
    'overall'::text AS dashboard_category,
    NULL::text AS service_category,
    r.revenue,
    COALESCE(s.sessions_sold, 0) AS sessions_sold
FROM overall_revenue r
LEFT JOIN overall_sessions s
  ON s.date = r.date
 AND s.location_id = r.location_id
UNION ALL
SELECT
    date,
    location_id,
    analytics_category AS dashboard_category,
    CASE WHEN analytics_category = 'service' THEN service_category ELSE NULL END AS service_category,
    revenue,
    sessions_sold
FROM item_metrics
WHERE analytics_category IS NOT NULL;

CREATE UNIQUE INDEX mv_sales_sessions_daily_unique_idx
    ON public.mv_sales_sessions_daily (location_id, date, dashboard_category, service_category);

CREATE MATERIALIZED VIEW public.mv_clients AS
WITH source_rows AS (
    SELECT
        a.invoice_id,
        a.invoice_number,
        a.patient_id,
        a.location_id,
        a.patient_id_norm AS patient_code,
        p.patient_no,
        p.archived,
        p.archived_at,
        a.location AS location_name,
        a.date_of_birth,
        a.gender,
        a.patient_acquired_at,
        a.patient_created_at,
        a.invoice_issued_at,
        a.invoice_date,
        a.age_group,
        a.month_acquired::integer AS month_acquired,
        a.year_acquired::integer AS year_acquired,
        a.item_type,
        a.item_name,
        a.source_quantity,
        a.sessions_sold,
        COALESCE(a.payments_applied, a.invoice_revenue, 0)::numeric AS payments_applied,
        a.client_source_category,
        a.client_source_label,
        a.client_source_detail,
        a.client_source_raw
    FROM public.mv_invoice_item_analytics a
    JOIN public.patients p ON p.id = a.patient_id
    WHERE a.patient_id IS NOT NULL
      AND a.location_id IS NOT NULL
),
first_invoice AS (
    SELECT DISTINCT ON (patient_id, location_id)
        patient_id,
        location_id,
        invoice_id,
        invoice_number
    FROM source_rows
    WHERE invoice_id IS NOT NULL
       OR invoice_number IS NOT NULL
    ORDER BY patient_id, location_id, COALESCE(invoice_issued_at::date, invoice_date), invoice_number
),
first_visit_sessions AS (
    SELECT
        sr.patient_id,
        sr.location_id,
        COALESCE(SUM(sr.payments_applied), 0)::numeric AS first_visit_revenue,
        COALESCE(SUM(
            COALESCE(
                sr.sessions_sold,
                CASE
                    WHEN lower(sr.item_name) LIKE '%12+1 session%'
                      OR lower(sr.item_name) LIKE '%12ss%'
                      OR lower(sr.item_name) LIKE '%13 session%' THEN 13
                    WHEN lower(sr.item_name) LIKE '%10 session%'
                      OR lower(sr.item_name) LIKE '%10ss%' THEN 10
                    WHEN lower(sr.item_name) LIKE '%6 session%'
                      OR lower(sr.item_name) LIKE '%6ss%' THEN 6
                    WHEN lower(sr.item_name) LIKE '%3 session%'
                      OR lower(sr.item_name) LIKE '%3ss%' THEN 3
                    WHEN lower(trim(sr.item_type)) = 'product' THEN 0
                    ELSE 1
                END * COALESCE(sr.source_quantity, 1)
            )
        ), 0)::numeric AS first_visit_sessions
    FROM source_rows sr
    JOIN first_invoice fi
      ON fi.patient_id = sr.patient_id
     AND fi.location_id = sr.location_id
     AND (
        (fi.invoice_id IS NOT NULL AND fi.invoice_id = sr.invoice_id)
        OR (
            fi.invoice_id IS NULL
            AND lower(trim(coalesce(fi.invoice_number, ''))) = lower(trim(coalesce(sr.invoice_number, '')))
        )
     )
    GROUP BY sr.patient_id, sr.location_id
),
first_acquisition AS (
    SELECT DISTINCT ON (patient_id, location_id)
        patient_id,
        location_id,
        month_acquired,
        year_acquired,
        make_date(year_acquired, month_acquired, 1) AS acquired_month_start
    FROM source_rows
    WHERE year_acquired IS NOT NULL
      AND month_acquired BETWEEN 1 AND 12
    ORDER BY patient_id, location_id, year_acquired, month_acquired
),
latest_context AS (
    SELECT DISTINCT ON (patient_id, location_id)
        patient_id,
        location_id,
        age_group
    FROM source_rows
    WHERE age_group IS NOT NULL
    ORDER BY patient_id, location_id, invoice_date DESC NULLS LAST
),
client_summary AS (
    SELECT
        patient_id,
        location_id,
        MIN(patient_code) AS patient_code,
        MIN(patient_no) AS patient_no,
        BOOL_OR(archived) AS archived,
        MAX(archived_at) AS archived_at,
        MIN(location_name) AS location_name,
        MIN(date_of_birth) AS date_of_birth,
        MIN(gender) AS gender,
        MIN(patient_acquired_at) AS patient_acquired_at,
        MIN(patient_created_at) AS patient_created_at,
        MIN(invoice_date) AS first_invoice_date,
        MAX(invoice_date) AS latest_invoice_date,
        COUNT(*) AS invoice_item_count,
        COALESCE(SUM(payments_applied), 0)::numeric AS lifetime_spending,
        MAX(client_source_category) AS client_source_category,
        MAX(client_source_label) AS client_source_label,
        MAX(client_source_detail) AS client_source_detail,
        MAX(client_source_raw) AS client_source_raw
    FROM source_rows
    GROUP BY patient_id, location_id
)
SELECT
    s.patient_id,
    s.location_id,
    s.patient_code,
    s.patient_no,
    s.archived,
    s.archived_at,
    s.location_name,
    s.date_of_birth,
    s.gender,
    COALESCE(c.age_group, 'Unknown') AS age_group,
    s.patient_acquired_at,
    s.patient_created_at,
    a.month_acquired,
    a.year_acquired,
    a.acquired_month_start,
    s.first_invoice_date,
    s.latest_invoice_date,
    s.invoice_item_count,
    s.lifetime_spending,
    s.client_source_category,
    s.client_source_label,
    s.client_source_detail,
    s.client_source_raw,
    COALESCE(fvs.first_visit_revenue, 0)::numeric AS first_visit_revenue,
    COALESCE(fvs.first_visit_sessions, 0)::numeric AS first_visit_sessions
FROM client_summary s
LEFT JOIN first_acquisition a
  ON a.patient_id = s.patient_id
 AND a.location_id = s.location_id
LEFT JOIN latest_context c
  ON c.patient_id = s.patient_id
 AND c.location_id = s.location_id
LEFT JOIN first_visit_sessions fvs
  ON fvs.patient_id = s.patient_id
 AND fvs.location_id = s.location_id;

CREATE UNIQUE INDEX mv_clients_unique_idx
    ON public.mv_clients (location_id, patient_id);
CREATE INDEX mv_clients_acquired_month_idx
    ON public.mv_clients (location_id, year_acquired, month_acquired);
CREATE INDEX mv_clients_source_idx
    ON public.mv_clients (location_id, client_source_category, client_source_label);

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
    WHERE c.client_source_category = 'referrals'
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

CREATE UNIQUE INDEX IF NOT EXISTS mv_partner_referrals_unique_idx
    ON public.mv_partner_referrals (location_id, partner_id, client_source_label, client_source_detail, month);
CREATE INDEX IF NOT EXISTS mv_partner_referrals_channel_idx
    ON public.mv_partner_referrals (location_id, client_source_label, year, month);

DROP MATERIALIZED VIEW IF EXISTS public.mv_appointments_analytics;

CREATE MATERIALIZED VIEW public.mv_appointments_analytics AS
SELECT
    a.id AS appointment_id,
    a.location_id,
    a.patient_id,
    a.employee_id,
    a.scheduled_at,
    a.status,
    p.client_source_category,
    s.category AS service_category,
    CASE
        WHEN s.id IS NOT NULL THEN 'At Center'::text
        ELSE NULL::text
    END AS service_type,
    CASE
        WHEN lower(s.name) LIKE '%initial%' OR lower(s.name) LIKE '%assessment%' THEN 'new'::text
        ELSE 'repeat'::text
    END AS client_type,
    CASE
        WHEN a.archived = FALSE
         AND a.archived_at IS NULL
         AND a.patient_arrived IS TRUE
         AND a.did_not_arrive IS DISTINCT FROM TRUE
         AND a.cancellation_time IS NULL THEN TRUE
        ELSE FALSE
    END AS is_completed
FROM public.appointments a
JOIN public.patients p ON p.id = a.patient_id
LEFT JOIN public.services s ON s.id = a.service_id
WHERE a.archived = FALSE
  AND a.archived_at IS NULL
  AND COALESCE(p.archived, FALSE) = FALSE
  AND p.archived_at IS NULL;

CREATE UNIQUE INDEX mv_appointments_analytics_unique_idx
    ON public.mv_appointments_analytics (appointment_id);

CREATE INDEX mv_appointments_analytics_filter_idx
    ON public.mv_appointments_analytics (location_id, employee_id, service_type, scheduled_at);

DO $$
BEGIN
    IF to_regprocedure('public.commit_import(uuid)') IS NOT NULL
       AND to_regprocedure('public.commit_import_without_patient_archive(uuid)') IS NULL THEN
        ALTER FUNCTION public.commit_import(UUID) RENAME TO commit_import_without_patient_archive;
    END IF;
END;
$$;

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

    IF v_detected_type <> 'patients' THEN
        PERFORM public.commit_import_without_patient_archive(p_import_log_id);
        RETURN;
    END IF;

    IF v_status <> 'validated'::import_status THEN
        RAISE EXCEPTION 'Import session must be in "validated" status before committing. Current status is "%".', v_status;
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
END;
$$ LANGUAGE plpgsql;

SELECT public.refresh_analytics_views();
