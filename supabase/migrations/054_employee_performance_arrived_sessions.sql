DROP MATERIALIZED VIEW IF EXISTS mv_employee_performance;

CREATE MATERIALIZED VIEW mv_employee_performance AS
SELECT
    a.id AS appointment_id,
    a.location_id,
    l.name AS location,
    a.patient_id,
    a.employee_id,
    e.full_name AS employee_name,
    a.scheduled_at AS appointment_start,
    a.end_at AS appointment_end,
    a.status,
    (
        a.patient_arrived IS TRUE
        AND a.did_not_arrive IS DISTINCT FROM TRUE
        AND a.cancellation_time IS NULL
    ) AS is_completed,
    CASE
        WHEN a.patient_arrived IS TRUE
         AND a.did_not_arrive IS DISTINCT FROM TRUE
         AND a.cancellation_time IS NULL THEN 1
        ELSE 0
    END AS sessions_delivered,
    CASE
        WHEN a.patient_arrived IS TRUE
         AND a.did_not_arrive IS DISTINCT FROM TRUE
         AND a.cancellation_time IS NULL
         AND a.end_at IS NOT NULL
            THEN GREATEST(EXTRACT(EPOCH FROM (a.end_at - a.scheduled_at)) / 3600.0, 0)
        WHEN a.patient_arrived IS TRUE
         AND a.did_not_arrive IS DISTINCT FROM TRUE
         AND a.cancellation_time IS NULL
            THEN 1
        ELSE 0
    END AS delivered_hours
FROM appointments a
JOIN locations l ON l.id = a.location_id
LEFT JOIN employees e ON e.id = a.employee_id
WHERE COALESCE(a.archived, FALSE) = FALSE
  AND a.archived_at IS NULL;

CREATE UNIQUE INDEX mv_employee_performance_unique_idx
    ON mv_employee_performance (appointment_id);
CREATE INDEX mv_employee_performance_filter_idx
    ON mv_employee_performance (location_id, employee_id, appointment_start);
