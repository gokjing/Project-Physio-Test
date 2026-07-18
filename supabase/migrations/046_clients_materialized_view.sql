-- 046_clients_materialized_view.sql
-- Client-level acquisition view built from invoice item analytics. This keeps
-- acquisition month/year reporting out of the patients table.

DROP MATERIALIZED VIEW IF EXISTS mv_clients;

CREATE MATERIALIZED VIEW mv_clients AS
WITH source_rows AS (
    SELECT
        patient_id,
        location_id,
        patient_id_norm AS patient_code,
        location AS location_name,
        date_of_birth,
        gender,
        patient_acquired_at,
        patient_created_at,
        invoice_date,
        age_group,
        month_acquired::integer AS month_acquired,
        year_acquired::integer AS year_acquired,
        COALESCE(payments_applied, invoice_revenue, 0)::numeric AS payments_applied
    FROM mv_invoice_item_analytics
    WHERE patient_id IS NOT NULL
      AND location_id IS NOT NULL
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
        COALESCE(SUM(payments_applied), 0)::numeric AS lifetime_spending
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
    s.lifetime_spending
FROM client_summary s
LEFT JOIN first_acquisition a
  ON a.patient_id = s.patient_id
 AND a.location_id = s.location_id
LEFT JOIN latest_context c
  ON c.patient_id = s.patient_id
 AND c.location_id = s.location_id;

CREATE UNIQUE INDEX mv_clients_unique_idx
    ON mv_clients (location_id, patient_id);

CREATE INDEX mv_clients_acquired_month_idx
    ON mv_clients (location_id, year_acquired, month_acquired);

CREATE OR REPLACE FUNCTION refresh_analytics_views()
RETURNS VOID SECURITY DEFINER AS $$
BEGIN
    REFRESH MATERIALIZED VIEW mv_daily_summary;
    REFRESH MATERIALIZED VIEW mv_employee_summary;
    REFRESH MATERIALIZED VIEW mv_partner_referrals;
    REFRESH MATERIALIZED VIEW mv_invoice_item_analytics;
    REFRESH MATERIALIZED VIEW mv_sales_sessions_daily;
    REFRESH MATERIALIZED VIEW mv_employee_performance;
    REFRESH MATERIALIZED VIEW mv_clients;
END;
$$ LANGUAGE plpgsql;
