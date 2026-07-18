-- Separate ERP patient acquisition date from database row creation time.
-- `patients.created_at` remains the Supabase/import timestamp.
-- `patients.patient_acquired_at` stores the patient-created date from ERP exports.

ALTER TABLE patients
    ADD COLUMN IF NOT EXISTS patient_acquired_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE staging_patients
    ADD COLUMN IF NOT EXISTS patient_acquired_at VARCHAR(255);

DROP MATERIALIZED VIEW IF EXISTS mv_sales_sessions_daily;
DROP MATERIALIZED VIEW IF EXISTS mv_invoice_item_analytics;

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
