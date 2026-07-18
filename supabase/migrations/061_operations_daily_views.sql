-- 061_operations_daily_views.sql
-- Create a minimal materialized view for operations daily overview metrics.

DROP MATERIALIZED VIEW IF EXISTS mv_appointments_analytics;

CREATE MATERIALIZED VIEW mv_appointments_analytics AS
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
        -- Classify as 'new' client if it's an Initial Assessment/Appointment
        WHEN lower(s.name) LIKE '%initial%' OR lower(s.name) LIKE '%assessment%' THEN 'new'::text
        ELSE 'repeat'::text
    END AS client_type,
    CASE
        -- Session is completed if patient arrived, didn't fail to arrive, and wasn't cancelled
        WHEN a.archived = FALSE
         AND a.archived_at IS NULL
         AND a.patient_arrived IS TRUE
         AND a.did_not_arrive IS DISTINCT FROM TRUE
         AND a.cancellation_time IS NULL THEN TRUE
        ELSE FALSE
    END AS is_completed
FROM appointments a
JOIN patients p ON p.id = a.patient_id
LEFT JOIN services s ON s.id = a.service_id
WHERE a.archived = FALSE
  AND a.archived_at IS NULL;

CREATE UNIQUE INDEX mv_appointments_analytics_unique_idx
    ON mv_appointments_analytics (appointment_id);

CREATE INDEX mv_appointments_analytics_filter_idx
    ON mv_appointments_analytics (location_id, employee_id, scheduled_at);

-- Update refresh function to include the new view
CREATE OR REPLACE FUNCTION refresh_analytics_views()
RETURNS VOID SECURITY DEFINER AS $$
BEGIN
    REFRESH MATERIALIZED VIEW mv_invoice_item_analytics;
    REFRESH MATERIALIZED VIEW mv_sales_sessions_daily;
    REFRESH MATERIALIZED VIEW mv_clients;
    REFRESH MATERIALIZED VIEW mv_partner_referrals;
    REFRESH MATERIALIZED VIEW mv_daily_summary;
    REFRESH MATERIALIZED VIEW mv_employee_summary;
    REFRESH MATERIALIZED VIEW mv_employee_performance;
    REFRESH MATERIALIZED VIEW mv_appointments_analytics;
END;
$$ LANGUAGE plpgsql;
