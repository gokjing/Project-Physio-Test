-- 014_phase4_analytics.sql
-- Analytics storage layer for Phase 4 sales and therapist performance.

ALTER TABLE patients
    ADD COLUMN IF NOT EXISTS referral_type VARCHAR(100),
    ADD COLUMN IF NOT EXISTS referral_extra_information TEXT,
    ADD COLUMN IF NOT EXISTS referring_doctor VARCHAR(255),
    ADD COLUMN IF NOT EXISTS patient_acquired_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE invoices
    ADD COLUMN IF NOT EXISTS business VARCHAR(255),
    ADD COLUMN IF NOT EXISTS status VARCHAR(100),
    ADD COLUMN IF NOT EXISTS archived BOOLEAN DEFAULT FALSE NOT NULL,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS end_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS patient_arrived BOOLEAN,
    ADD COLUMN IF NOT EXISTS did_not_arrive BOOLEAN,
    ADD COLUMN IF NOT EXISTS cancellation_time TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS archived BOOLEAN DEFAULT FALSE NOT NULL,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE;

CREATE TABLE IF NOT EXISTS invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    invoice_item_code VARCHAR(255),
    invoice_number VARCHAR(100) NOT NULL,
    invoice_date TIMESTAMP WITH TIME ZONE NOT NULL,
    item_code VARCHAR(100),
    name VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL,
    unit_price NUMERIC(15, 2),
    quantity NUMERIC(15, 2),
    total NUMERIC(15, 2) DEFAULT 0.00 NOT NULL,
    practitioner_id VARCHAR(255),
    practitioner VARCHAR(255),
    business VARCHAR(255),
    archived BOOLEAN DEFAULT FALSE NOT NULL,
    archived_at TIMESTAMP WITH TIME ZONE,
    import_log_id UUID REFERENCES import_logs(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_location_invoice_item_code UNIQUE (location_id, invoice_item_code)
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_location_invoice
    ON invoice_items (location_id, invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoice_items_location_invoice_date
    ON invoice_items (location_id, invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoice_items_patient
    ON invoice_items (patient_id);

ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view invoice items for their location" ON invoice_items;
CREATE POLICY "Users can view invoice items for their location"
    ON invoice_items FOR SELECT
    USING (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    );

ALTER TABLE staging_patients
    ADD COLUMN IF NOT EXISTS referral_type VARCHAR(255),
    ADD COLUMN IF NOT EXISTS referral_extra_information VARCHAR(1024),
    ADD COLUMN IF NOT EXISTS referring_doctor VARCHAR(255),
    ADD COLUMN IF NOT EXISTS patient_acquired_at VARCHAR(255);

ALTER TABLE staging_invoices
    ADD COLUMN IF NOT EXISTS business VARCHAR(255),
    ADD COLUMN IF NOT EXISTS status VARCHAR(255),
    ADD COLUMN IF NOT EXISTS issue_time VARCHAR(255),
    ADD COLUMN IF NOT EXISTS archived VARCHAR(100),
    ADD COLUMN IF NOT EXISTS archived_at VARCHAR(255);

ALTER TABLE staging_appointments
    ADD COLUMN IF NOT EXISTS end_at VARCHAR(255),
    ADD COLUMN IF NOT EXISTS patient_arrived VARCHAR(100),
    ADD COLUMN IF NOT EXISTS did_not_arrive VARCHAR(100),
    ADD COLUMN IF NOT EXISTS cancellation_time VARCHAR(255),
    ADD COLUMN IF NOT EXISTS archived VARCHAR(100),
    ADD COLUMN IF NOT EXISTS archived_at VARCHAR(255);

CREATE TABLE IF NOT EXISTS staging_invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES import_logs(id) ON DELETE CASCADE,
    invoice_item_code VARCHAR(255),
    invoice_number VARCHAR(255),
    invoice_date VARCHAR(255),
    patient_code VARCHAR(255),
    item_code VARCHAR(255),
    name VARCHAR(255),
    type VARCHAR(255),
    unit_price VARCHAR(255),
    quantity VARCHAR(255),
    total VARCHAR(255),
    practitioner_id VARCHAR(255),
    practitioner VARCHAR(255),
    business VARCHAR(255),
    archived VARCHAR(100),
    archived_at VARCHAR(255),
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staging_invoice_items_import
    ON staging_invoice_items (import_log_id);

DROP MATERIALIZED VIEW IF EXISTS mv_sales_sessions_daily;
DROP MATERIALIZED VIEW IF EXISTS mv_invoice_item_analytics;
DROP MATERIALIZED VIEW IF EXISTS mv_therapist_performance;

CREATE MATERIALIZED VIEW mv_invoice_item_analytics AS
WITH normalized AS (
    SELECT
        ii.id AS invoice_item_id,
        ii.location_id,
        l.name AS location,
        i.id AS invoice_id,
        ii.invoice_number,
        upper(trim(ii.invoice_number)) AS invoice_number_norm,
        ii.invoice_date AS invoice_datetime_norm,
        ii.invoice_date::date AS invoice_date,
        ii.invoice_date::time AS invoice_time,
        i.issued_at::date AS invoice_issue_date,
        i.issued_at::time AS invoice_issue_time,
        i.issued_at AS invoice_issued_at,
        ii.patient_id,
        upper(trim(p.patient_code)) AS patient_id_norm,
        ii.business,
        ii.type AS item_type,
        ii.name AS item_name,
        ii.quantity AS source_quantity,
        ii.total AS item_revenue,
        i.amount AS invoice_revenue,
        p.date_of_birth,
        p.patient_acquired_at,
        p.created_at AS patient_created_at,
        p.gender,
        p.referral_type,
        CASE lower(trim(ii.type))
            WHEN 'package' THEN 'service'
            WHEN 'billable item' THEN 'service'
            WHEN 'product' THEN 'product'
            ELSE NULL
        END AS analytics_category
    FROM invoice_items ii
    JOIN patients p ON p.id = ii.patient_id
    JOIN locations l ON l.id = ii.location_id
    JOIN invoices i
      ON i.id = ii.invoice_id
     AND i.location_id = ii.location_id
     AND i.patient_id = ii.patient_id
    WHERE ii.archived = FALSE
      AND ii.archived_at IS NULL
      AND i.archived = FALSE
      AND i.archived_at IS NULL
)
SELECT
    n.*,
    to_char(n.invoice_datetime_norm AT TIME ZONE 'UTC', 'YYYYMMDD HH24:MI:SS')
        || ' ' || n.patient_id_norm AS invoice_join_key,
    'overall'::text AS dashboard_category,
    CASE
        WHEN n.analytics_category = 'service'
             AND n.item_name IN ('Acupuncture Threapy', 'Acupuncture', 'Accupuncture', 'Acupuncture 6 Sessions', 'Acupuncture Therapy (6 sessions)')
            THEN 'Acupuncture'
        WHEN n.analytics_category = 'service' THEN 'Physiotherapy'
        ELSE NULL
    END AS service_category,
    CASE
        WHEN lower(trim(n.item_type)) = 'product' THEN 0
        WHEN n.item_name IN (
            'Standard physiotherapy',
            'Acupuncture Threapy',
            'Acupuncture',
            'Accupuncture',
            'Pain Management Consultation'
        ) AND lower(trim(n.item_type)) = 'billable item' THEN 1
        WHEN n.item_name IN ('Standard Physio 6 Sessions', 'New Standard Package (6 sessions)', 'Acupuncture 6 Sessions', 'Acupuncture Therapy (6 sessions)')
            AND lower(trim(n.item_type)) = 'package' THEN 6
        WHEN n.item_name IN ('New Standard Package (3 sessions)', 'Physio (A) Package', 'Sports Therapy Package (3 session )')
            AND lower(trim(n.item_type)) = 'package' THEN 3
        WHEN n.item_name IN ('FREE PROMO', 'PMI-REF-1')
            AND lower(trim(n.item_type)) = 'package' THEN 1
        WHEN n.item_name IN ('Standard Package (New) 12+1 session', 'Stroke Package (12 +1 Session)', 'New Standard Package (12+1 Session)')
            AND lower(trim(n.item_type)) = 'package' THEN 13
        WHEN n.item_name = 'Therapy 10' AND lower(trim(n.item_type)) = 'package' THEN 10
        ELSE NULL
    END AS derived_quantity,
    CASE
        WHEN lower(trim(n.item_type)) = 'product' THEN 0
        WHEN lower(trim(n.item_type)) IN ('package', 'billable item') THEN
            CASE
                WHEN n.item_name IN (
                    'Standard physiotherapy',
                    'Acupuncture Threapy',
                    'Acupuncture',
                    'Accupuncture',
                    'Pain Management Consultation',
                    'FREE PROMO',
                    'PMI-REF-1'
                ) THEN 1
                WHEN n.item_name IN ('Standard Physio 6 Sessions', 'New Standard Package (6 sessions)', 'Acupuncture 6 Sessions', 'Acupuncture Therapy (6 sessions)') THEN 6
                WHEN n.item_name IN ('New Standard Package (3 sessions)', 'Physio (A) Package', 'Sports Therapy Package (3 session )') THEN 3
                WHEN n.item_name IN ('Standard Package (New) 12+1 session', 'Stroke Package (12 +1 Session)', 'New Standard Package (12+1 Session)') THEN 13
                WHEN n.item_name = 'Therapy 10' THEN 10
                ELSE NULL
            END
        ELSE NULL
    END AS sessions_sold,
    CASE
        WHEN lower(trim(n.item_type)) = 'product' THEN 'classified'
        WHEN lower(trim(n.item_type)) = 'billable item'
             AND n.item_name IN ('Standard physiotherapy', 'Acupuncture Threapy', 'Acupuncture', 'Accupuncture', 'Pain Management Consultation') THEN 'classified'
        WHEN lower(trim(n.item_type)) = 'package'
             AND n.item_name IN (
                'Standard Physio 6 Sessions',
                'New Standard Package (6 sessions)',
                'New Standard Package (3 sessions)',
                'FREE PROMO',
                'Standard Package (New) 12+1 session',
                'Acupuncture 6 Sessions',
                'Physio (A) Package',
                'PMI-REF-1',
                'Stroke Package (12 +1 Session)',
                'Acupuncture Therapy (6 sessions)',
                'Therapy 10',
                'Sports Therapy Package (3 session )',
                'New Standard Package (12+1 Session)'
             ) THEN 'classified'
        ELSE 'needs_business_decision'
    END AS classification_status,
    EXTRACT(YEAR FROM age(n.invoice_date, n.date_of_birth))::integer AS age,
    CASE
        WHEN n.date_of_birth IS NULL THEN NULL
        WHEN EXTRACT(YEAR FROM age(n.invoice_date, n.date_of_birth)) < 30 THEN '0-29'
        WHEN EXTRACT(YEAR FROM age(n.invoice_date, n.date_of_birth)) < 60 THEN '30-59'
        WHEN EXTRACT(YEAR FROM age(n.invoice_date, n.date_of_birth)) < 75 THEN '60-74'
        ELSE '75+'
    END AS age_group,
    EXTRACT(MONTH FROM COALESCE(n.patient_acquired_at, n.patient_created_at))::integer AS month_acquired,
    EXTRACT(YEAR FROM COALESCE(n.patient_acquired_at, n.patient_created_at))::integer AS year_acquired,
    CASE n.referral_type
        WHEN '1061' THEN 'Facebook'
        WHEN '1062' THEN 'Google Search'
        WHEN '1138' THEN 'Dr. Suresh'
        WHEN '1139' THEN 'Dr. Nandhini'
        WHEN '1140' THEN 'Walk-In'
        ELSE 'Other'
    END AS referral_source
FROM normalized n;

CREATE UNIQUE INDEX mv_invoice_item_analytics_unique_idx
    ON mv_invoice_item_analytics (invoice_item_id);
CREATE INDEX mv_invoice_item_analytics_filter_idx
    ON mv_invoice_item_analytics (location_id, invoice_date, analytics_category, service_category);

CREATE MATERIALIZED VIEW mv_sales_sessions_daily AS
WITH overall_revenue AS (
    SELECT
        i.issued_at::date AS date,
        i.location_id,
        COALESCE(SUM(i.amount), 0.00) AS revenue
    FROM invoices i
    WHERE i.archived = FALSE
      AND i.archived_at IS NULL
    GROUP BY i.issued_at::date, i.location_id
),
item_metrics AS (
    SELECT
        invoice_date AS date,
        location_id,
        analytics_category,
        service_category,
        COALESCE(SUM(item_revenue), 0.00) AS revenue,
        COALESCE(SUM(sessions_sold), 0) AS sessions_sold
    FROM mv_invoice_item_analytics
    GROUP BY invoice_date, location_id, analytics_category, service_category
),
overall_sessions AS (
    SELECT
        invoice_date AS date,
        location_id,
        COALESCE(SUM(sessions_sold), 0) AS sessions_sold
    FROM mv_invoice_item_analytics
    WHERE analytics_category = 'service'
    GROUP BY invoice_date, location_id
),
overall_metrics AS (
    SELECT
        COALESCE(r.date, s.date) AS date,
        COALESCE(r.location_id, s.location_id) AS location_id,
        COALESCE(r.revenue, 0.00) AS revenue,
        COALESCE(s.sessions_sold, 0) AS sessions_sold
    FROM overall_revenue r
    FULL OUTER JOIN overall_sessions s
        ON s.date = r.date
       AND s.location_id = r.location_id
)
SELECT
    m.date,
    m.location_id,
    'overall'::text AS dashboard_category,
    NULL::text AS service_category,
    m.revenue,
    m.sessions_sold
FROM overall_metrics m
UNION ALL
SELECT
    m.date,
    m.location_id,
    m.analytics_category AS dashboard_category,
    m.service_category,
    m.revenue,
    m.sessions_sold
FROM item_metrics m;

CREATE UNIQUE INDEX mv_sales_sessions_daily_unique_idx
    ON mv_sales_sessions_daily (location_id, date, dashboard_category, service_category);

DROP MATERIALIZED VIEW IF EXISTS mv_therapist_performance;
DO $$
BEGIN
    IF to_regclass('public.therapists') IS NOT NULL THEN
        EXECUTE $exec$
        CREATE MATERIALIZED VIEW mv_therapist_performance AS
        SELECT
            a.id AS appointment_id,
            a.location_id,
            l.name AS location,
            a.patient_id,
            a.therapist_id,
            t.full_name AS therapist_name,
            a.scheduled_at AS appointment_start,
            a.end_at AS appointment_end,
            CASE
                WHEN a.archived = FALSE
                 AND a.archived_at IS NULL
                 AND a.patient_arrived IS TRUE
                 AND a.did_not_arrive IS DISTINCT FROM TRUE
                 AND a.cancellation_time IS NULL THEN TRUE
                ELSE FALSE
            END AS is_completed,
            CASE
                WHEN a.archived = FALSE
                 AND a.archived_at IS NULL
                 AND a.patient_arrived IS TRUE
                 AND a.did_not_arrive IS DISTINCT FROM TRUE
                 AND a.cancellation_time IS NULL THEN 1
                ELSE 0
            END AS sessions_delivered,
            CASE
                WHEN a.archived = FALSE
                 AND a.archived_at IS NULL
                 AND a.patient_arrived IS TRUE
                 AND a.did_not_arrive IS DISTINCT FROM TRUE
                 AND a.cancellation_time IS NULL
                 AND a.end_at > a.scheduled_at
                    THEN EXTRACT(EPOCH FROM (a.end_at - a.scheduled_at)) / 3600.0
                ELSE 0
            END AS delivered_hours,
            a.revenue
        FROM appointments a
        JOIN locations l ON l.id = a.location_id
        LEFT JOIN therapists t ON t.id = a.therapist_id
        WHERE a.archived = FALSE
          AND a.archived_at IS NULL;
        $exec$;

        EXECUTE $exec$
        CREATE UNIQUE INDEX mv_therapist_performance_unique_idx
            ON mv_therapist_performance (appointment_id);
        $exec$;

        EXECUTE $exec$
        CREATE INDEX mv_therapist_performance_filter_idx
            ON mv_therapist_performance (location_id, therapist_id, appointment_start);
        $exec$;

        EXECUTE $exec$
        CREATE OR REPLACE FUNCTION refresh_analytics_views()
        RETURNS VOID SECURITY DEFINER AS $func$
        BEGIN
            REFRESH MATERIALIZED VIEW mv_daily_summary;
            REFRESH MATERIALIZED VIEW mv_therapist_summary;
            REFRESH MATERIALIZED VIEW mv_partner_referrals;
            REFRESH MATERIALIZED VIEW mv_invoice_item_analytics;
            REFRESH MATERIALIZED VIEW mv_sales_sessions_daily;
            REFRESH MATERIALIZED VIEW mv_therapist_performance;
        END;
        $func$ LANGUAGE plpgsql;
        $exec$;
    END IF;
END$$;
