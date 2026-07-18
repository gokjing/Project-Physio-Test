-- Recreate materialized views to calculate patient acquisition date based on their first purchase date.
-- Drops and recreates mv_partner_referrals, mv_clients, mv_sales_sessions_daily, and mv_invoice_item_analytics.

DROP MATERIALIZED VIEW IF EXISTS mv_partner_referrals;
DROP MATERIALIZED VIEW IF EXISTS mv_clients;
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
        ii.total AS item_total,
        ii.practitioner,
        i.amount AS invoice_revenue,
        p.date_of_birth,
        -- Use the patient's first purchase date as patient_acquired_at, falling back to ERP registration date
        COALESCE(fp.first_purchase_date, p.patient_acquired_at, p.created_at) AS patient_acquired_at,
        p.created_at AS patient_created_at,
        p.gender,
        p.referral_type,
        p.referral_extra_information,
        p.client_source_category,
        p.client_source_label,
        p.client_source_detail,
        p.client_source_raw,
        m.analytics_category,
        CASE
            WHEN m.analytics_category = 'service' THEN 'At Center'
            ELSE NULL
        END AS service_type,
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
    LEFT JOIN (
        -- Calculate the patient's first purchase date at the center
        SELECT 
            patient_id, 
            MIN(invoice_date) AS first_purchase_date
        FROM invoice_items
        WHERE archived = FALSE 
          AND archived_at IS NULL
        GROUP BY patient_id
    ) fp ON fp.patient_id = ii.patient_id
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
    n.mapped_sessions_sold * COALESCE(n.source_quantity, 1) AS derived_quantity,
    CASE
        WHEN n.analytics_category = 'product' THEN 0
        WHEN n.analytics_category = 'service' THEN n.mapped_sessions_sold * COALESCE(n.source_quantity, 1)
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
    COALESCE(n.client_source_label, 'Other') AS referral_source,
    CASE
        WHEN n.total_paid IS NULL OR n.invoice_revenue = 0 THEN 0.00
        ELSE (n.invoice_revenue - n.total_paid) / n.invoice_revenue
    END AS percent_discount,
    CASE
        WHEN n.total_paid IS NULL OR n.invoice_revenue = 0 THEN n.item_total
        ELSE n.item_total * (n.total_paid / n.invoice_revenue)
    END AS payments_applied
FROM normalized n;

DROP INDEX IF EXISTS mv_invoice_item_analytics_unique_idx;
DROP INDEX IF EXISTS mv_invoice_item_analytics_filter_idx;
DROP INDEX IF EXISTS mv_invoice_item_analytics_client_source_idx;

CREATE UNIQUE INDEX IF NOT EXISTS mv_invoice_item_analytics_unique_idx
    ON mv_invoice_item_analytics (invoice_item_id);
CREATE INDEX IF NOT EXISTS mv_invoice_item_analytics_filter_idx
    ON mv_invoice_item_analytics (location_id, invoice_date, analytics_category, service_type, service_category, package_type);
CREATE INDEX IF NOT EXISTS mv_invoice_item_analytics_client_source_idx
    ON mv_invoice_item_analytics (location_id, client_source_category, client_source_label);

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

DROP INDEX IF EXISTS mv_sales_sessions_daily_unique_idx;
CREATE UNIQUE INDEX IF NOT EXISTS mv_sales_sessions_daily_unique_idx
    ON mv_sales_sessions_daily (location_id, date, dashboard_category, service_category);

CREATE MATERIALIZED VIEW mv_clients AS
WITH source_rows AS (
    SELECT
        invoice_id,
        invoice_number,
        patient_id,
        location_id,
        patient_id_norm AS patient_code,
        location AS location_name,
        date_of_birth,
        gender,
        patient_acquired_at,
        patient_created_at,
        invoice_issued_at,
        invoice_date,
        age_group,
        month_acquired::integer AS month_acquired,
        year_acquired::integer AS year_acquired,
        item_type,
        item_name,
        source_quantity,
        sessions_sold,
        COALESCE(payments_applied, invoice_revenue, 0)::numeric AS payments_applied,
        client_source_category,
        client_source_label,
        client_source_detail,
        client_source_raw
    FROM mv_invoice_item_analytics
    WHERE patient_id IS NOT NULL
      AND location_id IS NOT NULL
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

DROP INDEX IF EXISTS mv_clients_unique_idx;
DROP INDEX IF EXISTS mv_clients_acquired_month_idx;
DROP INDEX IF EXISTS mv_clients_source_idx;

CREATE UNIQUE INDEX IF NOT EXISTS mv_clients_unique_idx
    ON mv_clients (location_id, patient_id);
CREATE INDEX IF NOT EXISTS mv_clients_acquired_month_idx
    ON mv_clients (location_id, year_acquired, month_acquired);
CREATE INDEX IF NOT EXISTS mv_clients_source_idx
    ON mv_clients (location_id, client_source_category, client_source_label);

CREATE MATERIALIZED VIEW mv_partner_referrals AS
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
    FROM mv_clients c
    LEFT JOIN patients p ON p.id = c.patient_id
    LEFT JOIN partners ref_partner
      ON ref_partner.location_id = c.location_id
     AND ref_partner.status <> 'archived'
     AND regexp_replace(upper(trim(coalesce(c.client_source_detail, c.client_source_raw, ''))), '[[:space:]]*-[[:space:]]*', '-', 'g')
       = regexp_replace(upper(trim(coalesce(ref_partner.referral_id, ''))), '[[:space:]]*-[[:space:]]*', '-', 'g')
     AND coalesce(ref_partner.referral_id, '') <> ''
    WHERE c.client_source_category IN ('Referral', 'referral', 'referrals')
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
JOIN partners pt ON pt.id = cp.partner_id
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

DROP INDEX IF EXISTS mv_partner_referrals_unique_idx;
DROP INDEX IF EXISTS mv_partner_referrals_channel_idx;

CREATE UNIQUE INDEX IF NOT EXISTS mv_partner_referrals_unique_idx
    ON mv_partner_referrals (location_id, partner_id, client_source_label, client_source_detail, month);
CREATE INDEX IF NOT EXISTS mv_partner_referrals_channel_idx
    ON mv_partner_referrals (location_id, client_source_label, year, month);

-- Refresh all materialized views
SELECT refresh_analytics_views();
