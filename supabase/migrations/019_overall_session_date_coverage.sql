-- Preserve overall sessions sold even when invoice-item activity and invoice
-- revenue land on different daily buckets in historical exports.

DROP MATERIALIZED VIEW IF EXISTS mv_sales_sessions_daily;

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
