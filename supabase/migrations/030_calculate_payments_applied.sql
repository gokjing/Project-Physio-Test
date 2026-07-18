-- 030_calculate_payments_applied.sql
-- Drop old materialized views first
DROP MATERIALIZED VIEW IF EXISTS mv_sales_sessions_daily;
DROP MATERIALIZED VIEW IF EXISTS mv_invoice_item_analytics;

-- Recreate mv_invoice_item_analytics with payments_applied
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
        ii.total AS item_revenue, -- Raw item revenue for compatibility
        ii.total AS item_total,
        ii.practitioner,
        i.amount AS invoice_revenue,
        p.date_of_birth,
        p.patient_acquired_at,
        p.created_at AS patient_created_at,
        p.gender,
        p.referral_type,
        m.analytics_category,
        m.service_category,
        m.package_type,
        m.sessions_sold AS mapped_sessions_sold,
        pay.total_paid
    FROM invoice_items ii
    JOIN invoices i
      ON i.id = ii.invoice_id
     AND i.location_id = ii.location_id
     AND i.patient_id = ii.patient_id
    JOIN patients p ON p.id = ii.patient_id
    JOIN locations l ON l.id = ii.location_id
    LEFT JOIN invoice_item_category_mapping m
      ON lower(trim(m.item_name)) = lower(trim(ii.name))
     AND (
        m.item_type IS NULL
        OR lower(trim(m.item_type)) = lower(trim(ii.type))
     )
    LEFT JOIN (
        SELECT invoice_id, COALESCE(SUM(amount_paid), 0.00) AS total_paid
        FROM payments
        GROUP BY invoice_id
    ) pay ON pay.invoice_id = i.id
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
    n.mapped_sessions_sold AS derived_quantity,
    CASE
        WHEN n.analytics_category = 'product' THEN 0
        WHEN n.analytics_category = 'service' THEN n.mapped_sessions_sold
        ELSE NULL
    END AS sessions_sold,
    CASE
        WHEN n.analytics_category IS NULL THEN 'needs_business_decision'
        ELSE 'classified'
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
    END AS referral_source,
    -- Dynamic % discount formula: (invoice_amount - total_paid) / invoice_amount
    CASE
        WHEN n.total_paid IS NULL OR n.invoice_revenue = 0 THEN 0.00
        ELSE (n.invoice_revenue - n.total_paid) / n.invoice_revenue
    END AS percent_discount,
    -- Dynamic payments_applied formula: total * (1 - % discount)
    CASE
        WHEN n.total_paid IS NULL OR n.invoice_revenue = 0 THEN n.item_total
        ELSE n.item_total * (n.total_paid / n.invoice_revenue)
    END AS payments_applied
FROM normalized n;

-- Recreate index on mv_invoice_item_analytics
CREATE UNIQUE INDEX mv_invoice_item_analytics_unique_idx
    ON mv_invoice_item_analytics (invoice_item_id);
CREATE INDEX mv_invoice_item_analytics_filter_idx
    ON mv_invoice_item_analytics (location_id, invoice_date, analytics_category, service_category, package_type);

-- Recreate mv_sales_sessions_daily using payments_applied for revenue
CREATE MATERIALIZED VIEW mv_sales_sessions_daily AS
WITH overall_revenue AS (
    SELECT
        invoice_date AS date,
        location_id,
        COALESCE(SUM(payments_applied), 0.00) AS revenue
    FROM mv_invoice_item_analytics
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
    FROM mv_invoice_item_analytics
    WHERE analytics_category IS NOT NULL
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

-- Recreate unique index on mv_sales_sessions_daily
CREATE UNIQUE INDEX mv_sales_sessions_daily_unique_idx
    ON mv_sales_sessions_daily (location_id, date, dashboard_category, service_category);
