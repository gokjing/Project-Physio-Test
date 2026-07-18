-- 031_commit_invoice_payments.sql
-- Commit staging payments records when committing invoices import

CREATE OR REPLACE FUNCTION public.commit_import(p_import_log_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_status import_status;
    v_detected_type VARCHAR(100);
    v_location_id UUID;
    v_row_count INT;
BEGIN
    -- 1. Fetch import log details
    SELECT status, detected_type, location_id, row_count
    INTO v_status, v_detected_type, v_location_id, v_row_count
    FROM import_logs
    WHERE id = p_import_log_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Import log session with ID % not found.', p_import_log_id;
    END IF;

    -- 2. Verify validation status
    IF v_status <> 'validated'::import_status THEN
        RAISE EXCEPTION 'Import session must be in "validated" status before committing. Current status is "%".', v_status;
    END IF;

    -- 3. Execute transactional commit based on detected type
    CASE v_detected_type
        WHEN 'patients' THEN
            -- Upsert staging_patients -> patients (Resolving partner mappings)
            INSERT INTO patients (
                location_id,
                patient_code,
                first_name,
                last_name,
                date_of_birth,
                gender,
                source_partner_id,
                patient_acquired_at,
                referral_type,
                referral_extra_information,
                referring_doctor,
                created_at
            )
            SELECT
                sp.location_id,
                sp.patient_code,
                sp.first_name,
                sp.last_name,
                NULLIF(sp.date_of_birth, '')::date,
                sp.gender,
                COALESCE(pm.partner_id, p.id) AS source_partner_id,
                NULLIF(sp.patient_acquired_at, '')::timestamp with time zone,
                sp.referral_type,
                sp.referral_extra_information,
                sp.referring_doctor,
                now()
            FROM staging_patients sp
            LEFT JOIN partner_mapping pm ON pm.location_id = sp.location_id AND LOWER(TRIM(pm.erp_partner_name)) = LOWER(TRIM(sp.source_partner_name))
            LEFT JOIN partners p ON p.location_id = sp.location_id AND LOWER(TRIM(p.company_name)) = LOWER(TRIM(sp.source_partner_name))
            WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
            ON CONFLICT (location_id, patient_code) DO UPDATE
            SET
                first_name = EXCLUDED.first_name,
                last_name = EXCLUDED.last_name,
                date_of_birth = EXCLUDED.date_of_birth,
                gender = EXCLUDED.gender,
                source_partner_id = EXCLUDED.source_partner_id,
                patient_acquired_at = COALESCE(EXCLUDED.patient_acquired_at, patients.patient_acquired_at),
                referral_type = EXCLUDED.referral_type,
                referral_extra_information = EXCLUDED.referral_extra_information,
                referring_doctor = EXCLUDED.referring_doctor;

            -- Delete staging records
            DELETE FROM staging_patients WHERE import_log_id = p_import_log_id;

        WHEN 'therapists' THEN
            -- Upsert staging_therapists -> therapists
            INSERT INTO therapists (
                location_id,
                therapist_code,
                full_name,
                specialization,
                status,
                created_at
            )
            SELECT
                st.location_id,
                st.therapist_code,
                st.full_name,
                st.specialization,
                COALESCE(NULLIF(LOWER(TRIM(st.status)), ''), 'active'),
                now()
            FROM staging_therapists st
            WHERE st.import_log_id = p_import_log_id AND st.is_valid = TRUE
            ON CONFLICT (location_id, therapist_code) DO UPDATE
            SET
                full_name = EXCLUDED.full_name,
                specialization = EXCLUDED.specialization,
                status = EXCLUDED.status;

            -- Auto-create mapping table entries to avoid manual mapping for exact code matches
            INSERT INTO therapist_mapping (
                location_id,
                erp_therapist_code,
                therapist_id
            )
            SELECT
                t.location_id,
                t.therapist_code,
                t.id
            FROM therapists t
            WHERE t.location_id = v_location_id
            ON CONFLICT (location_id, erp_therapist_code) DO NOTHING;

            -- Delete staging records
            DELETE FROM staging_therapists WHERE import_log_id = p_import_log_id;

        WHEN 'services' THEN
            -- Upsert staging_services -> services
            INSERT INTO services (
                location_id,
                service_code,
                name,
                category,
                default_price,
                created_at
            )
            SELECT
                ss.location_id,
                ss.service_code,
                ss.name,
                ss.category,
                COALESCE(NULLIF(ss.default_price, '')::numeric, 0.00),
                now()
            FROM staging_services ss
            WHERE ss.import_log_id = p_import_log_id AND ss.is_valid = TRUE
            ON CONFLICT (location_id, service_code) DO UPDATE
            SET
                name = EXCLUDED.name,
                category = EXCLUDED.category,
                default_price = EXCLUDED.default_price;

            -- Auto-create mapping table entries for exact code matches
            INSERT INTO service_mapping (
                location_id,
                erp_service_code,
                service_id
            )
            SELECT
                s.location_id,
                s.service_code,
                s.id
            FROM services s
            WHERE s.location_id = v_location_id
            ON CONFLICT (location_id, erp_service_code) DO NOTHING;

            -- Delete staging records
            DELETE FROM staging_services WHERE import_log_id = p_import_log_id;

        WHEN 'appointments' THEN
            -- Deduplicated insert into appointments (resolving patient, therapist, service mappings)
            INSERT INTO appointments (
                location_id,
                patient_id,
                therapist_id,
                service_id,
                scheduled_at,
                end_at,
                status,
                patient_arrived,
                did_not_arrive,
                cancellation_time,
                archived,
                archived_at,
                revenue,
                import_log_id,
                created_at
            )
            SELECT
                sa.location_id,
                p.id AS patient_id,
                COALESCE(tm.therapist_id, t.id) AS therapist_id,
                COALESCE(sm.service_id, s.id) AS service_id,
                sa.scheduled_at::timestamp with time zone,
                NULLIF(sa.end_at, '')::timestamp with time zone,
                COALESCE(LOWER(TRIM(sa.status))::appointment_status, 'completed'::appointment_status),
                LOWER(COALESCE(NULLIF(TRIM(sa.patient_arrived), ''), 'false')) IN ('true', 't', 'yes', 'y', '1'),
                LOWER(COALESCE(NULLIF(TRIM(sa.did_not_arrive), ''), 'false')) IN ('true', 't', 'yes', 'y', '1'),
                NULLIF(sa.cancellation_time, '')::timestamp with time zone,
                LOWER(COALESCE(NULLIF(TRIM(sa.archived), ''), 'false')) IN ('true', 't', 'yes', 'y', '1'),
                NULLIF(sa.archived_at, '')::timestamp with time zone,
                COALESCE(NULLIF(sa.revenue, '')::numeric, 0.00),
                p_import_log_id,
                now()
            FROM staging_appointments sa
            JOIN patients p ON p.location_id = sa.location_id AND LOWER(TRIM(p.patient_code)) = LOWER(TRIM(sa.patient_code))
            LEFT JOIN therapist_mapping tm ON tm.location_id = sa.location_id AND LOWER(TRIM(tm.erp_therapist_code)) = LOWER(TRIM(sa.therapist_code))
            LEFT JOIN therapists t ON t.location_id = sa.location_id AND LOWER(TRIM(t.therapist_code)) = LOWER(TRIM(sa.therapist_code))
            LEFT JOIN service_mapping sm ON sm.location_id = sa.location_id AND LOWER(TRIM(sm.erp_service_code)) = LOWER(TRIM(sa.service_code))
            LEFT JOIN services s ON s.location_id = sa.location_id AND LOWER(TRIM(s.service_code)) = LOWER(TRIM(sa.service_code))
            WHERE sa.import_log_id = p_import_log_id AND sa.is_valid = TRUE
              AND NOT EXISTS (
                  SELECT 1 FROM appointments a
                  WHERE a.location_id = sa.location_id
                    AND a.patient_id = p.id
                    AND a.therapist_id = COALESCE(tm.therapist_id, t.id)
                    AND a.scheduled_at = sa.scheduled_at::timestamp with time zone
              );

            -- Delete staging records
            DELETE FROM staging_appointments WHERE import_log_id = p_import_log_id;

        WHEN 'invoices' THEN
            -- Upsert staging_invoices -> invoices
            -- Auto-associates with an appointment for the same patient within a 24-hour window using LATERAL proximity ordering
            INSERT INTO invoices (
                location_id,
                patient_id,
                appointment_id,
                invoice_number,
                amount,
                issued_at,
                business,
                status,
                archived,
                archived_at,
                import_log_id,
                created_at
            )
            SELECT
                si.location_id,
                p.id AS patient_id,
                appt.id AS appointment_id,
                si.invoice_number,
                COALESCE(NULLIF(si.amount, '')::numeric, 0.00),
                CASE
                    WHEN NULLIF(TRIM(si.issue_time), '') IS NULL THEN si.issued_at::timestamp with time zone
                    ELSE (si.issued_at::date + si.issue_time::time)::timestamp with time zone
                END,
                si.business,
                si.status,
                LOWER(COALESCE(NULLIF(TRIM(si.archived), ''), 'false')) IN ('true', 't', 'yes', 'y', '1'),
                NULLIF(si.archived_at, '')::timestamp with time zone,
                p_import_log_id,
                now()
            FROM staging_invoices si
            JOIN patients p ON p.location_id = si.location_id AND LOWER(TRIM(p.patient_code)) = LOWER(TRIM(si.patient_code))
            LEFT JOIN LATERAL (
                SELECT a.id
                FROM appointments a
                WHERE a.location_id = si.location_id
                  AND a.patient_id = p.id
                  AND a.scheduled_at >= (
                    CASE
                        WHEN NULLIF(TRIM(si.issue_time), '') IS NULL THEN si.issued_at::timestamp with time zone
                        ELSE (si.issued_at::date + si.issue_time::time)::timestamp with time zone
                    END - INTERVAL '24 hours'
                  )
                  AND a.scheduled_at <= (
                    CASE
                        WHEN NULLIF(TRIM(si.issue_time), '') IS NULL THEN si.issued_at::timestamp with time zone
                        ELSE (si.issued_at::date + si.issue_time::time)::timestamp with time zone
                    END + INTERVAL '24 hours'
                  )
                ORDER BY ABS(EXTRACT(EPOCH FROM (
                    a.scheduled_at - CASE
                        WHEN NULLIF(TRIM(si.issue_time), '') IS NULL THEN si.issued_at::timestamp with time zone
                        ELSE (si.issued_at::date + si.issue_time::time)::timestamp with time zone
                    END
                ))) ASC
                LIMIT 1
            ) appt ON TRUE
            WHERE si.import_log_id = p_import_log_id AND si.is_valid = TRUE
            ON CONFLICT (location_id, invoice_number) DO UPDATE
            SET
                patient_id = EXCLUDED.patient_id,
                appointment_id = COALESCE(EXCLUDED.appointment_id, invoices.appointment_id),
                amount = EXCLUDED.amount,
                issued_at = EXCLUDED.issued_at,
                business = EXCLUDED.business,
                status = EXCLUDED.status,
                archived = EXCLUDED.archived,
                archived_at = EXCLUDED.archived_at;

            -- Delete staging records
            DELETE FROM staging_invoices WHERE import_log_id = p_import_log_id;

            -- Commit virtual staging payments that correspond to these invoices
            INSERT INTO payments (
                location_id,
                invoice_id,
                amount_paid,
                payment_method,
                paid_at,
                import_log_id,
                created_at
            )
            SELECT
                sp.location_id,
                i.id AS invoice_id,
                COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00),
                sp.payment_method,
                sp.paid_at::timestamp with time zone,
                p_import_log_id,
                now()
            FROM staging_payments sp
            JOIN invoices i ON i.location_id = sp.location_id AND LOWER(TRIM(i.invoice_number)) = LOWER(TRIM(sp.invoice_number))
            WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
              AND NOT EXISTS (
                  SELECT 1 FROM payments pay
                  WHERE pay.location_id = sp.location_id
                    AND pay.invoice_id = i.id
                    AND pay.paid_at = sp.paid_at::timestamp with time zone
                    AND pay.amount_paid = COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00)
              );

            DELETE FROM staging_payments WHERE import_log_id = p_import_log_id;

            -- Relink any invoice items imported before their invoice existed.
            UPDATE invoice_items ii
            SET invoice_id = inv.id
            FROM invoices inv
            WHERE ii.location_id = inv.location_id
              AND ii.patient_id = inv.patient_id
              AND LOWER(TRIM(ii.invoice_number)) = LOWER(TRIM(inv.invoice_number))
              AND ii.location_id = v_location_id
              AND ii.invoice_id IS DISTINCT FROM inv.id;

        WHEN 'invoice_items' THEN
            -- Upsert staging_invoice_items -> invoice_items and link to invoice when invoice number/patient match.
            INSERT INTO invoice_items (
                location_id,
                invoice_id,
                patient_id,
                invoice_item_code,
                invoice_number,
                invoice_date,
                item_code,
                name,
                type,
                unit_price,
                quantity,
                total,
                practitioner_id,
                practitioner,
                business,
                archived,
                archived_at,
                import_log_id,
                created_at
            )
            SELECT
                sii.location_id,
                inv.id AS invoice_id,
                p.id AS patient_id,
                sii.invoice_item_code,
                sii.invoice_number,
                sii.invoice_date::timestamp with time zone,
                sii.item_code,
                sii.name,
                sii.type,
                NULLIF(sii.unit_price, '')::numeric,
                NULLIF(sii.quantity, '')::numeric,
                COALESCE(NULLIF(sii.total, '')::numeric, 0.00),
                sii.practitioner_id,
                sii.practitioner,
                sii.business,
                LOWER(COALESCE(NULLIF(TRIM(sii.archived), ''), 'false')) IN ('true', 't', 'yes', 'y', '1'),
                NULLIF(sii.archived_at, '')::timestamp with time zone,
                p_import_log_id,
                now()
            FROM staging_invoice_items sii
            JOIN patients p ON p.location_id = sii.location_id AND LOWER(TRIM(p.patient_code)) = LOWER(TRIM(sii.patient_code))
            LEFT JOIN invoices inv
                ON inv.location_id = sii.location_id
               AND inv.patient_id = p.id
               AND LOWER(TRIM(inv.invoice_number)) = LOWER(TRIM(sii.invoice_number))
            WHERE sii.import_log_id = p_import_log_id AND sii.is_valid = TRUE
            ON CONFLICT (location_id, invoice_item_code) DO UPDATE
            SET
                invoice_id = EXCLUDED.invoice_id,
                patient_id = EXCLUDED.patient_id,
                invoice_number = EXCLUDED.invoice_number,
                invoice_date = EXCLUDED.invoice_date,
                item_code = EXCLUDED.item_code,
                name = EXCLUDED.name,
                type = EXCLUDED.type,
                unit_price = EXCLUDED.unit_price,
                quantity = EXCLUDED.quantity,
                total = EXCLUDED.total,
                practitioner_id = EXCLUDED.practitioner_id,
                practitioner = EXCLUDED.practitioner,
                business = EXCLUDED.business,
                archived = EXCLUDED.archived,
                archived_at = EXCLUDED.archived_at;

            DELETE FROM staging_invoice_items WHERE import_log_id = p_import_log_id;

        WHEN 'payments' THEN
            -- Deduplicated staging_payments -> payments (resolving invoice reference)
            INSERT INTO payments (
                location_id,
                invoice_id,
                amount_paid,
                payment_method,
                paid_at,
                import_log_id,
                created_at
            )
            SELECT
                sp.location_id,
                i.id AS invoice_id,
                COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00),
                sp.payment_method,
                sp.paid_at::timestamp with time zone,
                p_import_log_id,
                now()
            FROM staging_payments sp
            JOIN invoices i ON i.location_id = sp.location_id AND LOWER(TRIM(i.invoice_number)) = LOWER(TRIM(sp.invoice_number))
            WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
              AND NOT EXISTS (
                  SELECT 1 FROM payments pay
                  WHERE pay.location_id = sp.location_id
                    AND pay.invoice_id = i.id
                    AND pay.paid_at = sp.paid_at::timestamp with time zone
                    AND pay.amount_paid = COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00)
              );

            -- Delete staging records
            DELETE FROM staging_payments WHERE import_log_id = p_import_log_id;

        ELSE
            RAISE EXCEPTION 'Unsupported import type: %', v_detected_type;
    END CASE;

    -- 4. Update import log status to committed
    UPDATE import_logs
    SET status = 'committed'
    WHERE id = p_import_log_id;

    -- 5. Refresh analytics views concurrently to reflect new data in dashboards
    PERFORM refresh_analytics_views();

END;
$function$
