-- 083_add_missing_archived_fields.sql
-- Add missing archived and archived_at columns to staging and target tables for therapists, services, and payments.
-- Drop nested legacy functions and consolidate the import pipeline into a single commit_import function.

-- 1. Add columns to staging tables
ALTER TABLE public.staging_therapists
    ADD COLUMN IF NOT EXISTS archived VARCHAR(100),
    ADD COLUMN IF NOT EXISTS archived_at VARCHAR(255);

ALTER TABLE public.staging_services
    ADD COLUMN IF NOT EXISTS archived VARCHAR(100),
    ADD COLUMN IF NOT EXISTS archived_at VARCHAR(255);

ALTER TABLE public.staging_payments
    ADD COLUMN IF NOT EXISTS archived VARCHAR(100),
    ADD COLUMN IF NOT EXISTS archived_at VARCHAR(255);

-- 2. Add columns to target tables
ALTER TABLE public.employees
    ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.services
    ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.payments
    ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE;

-- 3. Backfill existing records
UPDATE public.employees SET archived = FALSE WHERE archived IS NULL;
UPDATE public.services SET archived = FALSE WHERE archived IS NULL;
UPDATE public.payments SET archived = FALSE WHERE archived IS NULL;

-- 4. Apply triggers to staging tables
DROP TRIGGER IF EXISTS normalize_staging_therapists_archived_marker ON public.staging_therapists;
CREATE TRIGGER normalize_staging_therapists_archived_marker
    BEFORE INSERT OR UPDATE ON public.staging_therapists
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_staging_archived_marker();

DROP TRIGGER IF EXISTS normalize_staging_services_archived_marker ON public.staging_services;
CREATE TRIGGER normalize_staging_services_archived_marker
    BEFORE INSERT OR UPDATE ON public.staging_services
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_staging_archived_marker();

DROP TRIGGER IF EXISTS normalize_staging_payments_archived_marker ON public.staging_payments;
CREATE TRIGGER normalize_staging_payments_archived_marker
    BEFORE INSERT OR UPDATE ON public.staging_payments
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_staging_archived_marker();

-- 5. Consolidate commit_import function
-- Drop legacy renamed wrappers
DROP FUNCTION IF EXISTS public.commit_import_without_patient_phone(uuid);
DROP FUNCTION IF EXISTS public.commit_import_without_patient_archive(uuid);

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
    -- Fetch import details
    SELECT status, detected_type, location_id, row_count
    INTO v_status, v_detected_type, v_location_id, v_row_count
    FROM public.import_logs
    WHERE id = p_import_log_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Import log session with ID % not found.', p_import_log_id;
    END IF;

    -- Verify validation status
    IF v_status <> 'validated'::import_status THEN
        RAISE EXCEPTION 'Import session must be in "validated" status before committing. Current status is "%".', v_status;
    END IF;

    -- Execute transactional commit based on detected type
    CASE v_detected_type
        WHEN 'patients' THEN
            -- Upsert staging_patients -> patients
            INSERT INTO public.patients (
                location_id,
                patient_code,
                patient_no,
                phone_number,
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
                NULLIF(sp.phone_number, ''),
                sp.first_name,
                sp.last_name,
                NULLIF(sp.date_of_birth, '')::date,
                sp.gender,
                COALESCE(pm.partner_id, p.id) AS source_partner_id,
                NULLIF(sp.patient_acquired_at, '')::timestamp with time zone,
                sp.referral_type,
                sp.referral_extra_information,
                sp.referring_doctor,
                COALESCE(sp.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN sp.archived = 'true' THEN COALESCE(NULLIF(sp.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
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
                patient_no = COALESCE(EXCLUDED.patient_no, patients.patient_no),
                phone_number = COALESCE(EXCLUDED.phone_number, patients.phone_number),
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

        WHEN 'therapists' THEN
            -- Upsert staging_therapists -> employees
            INSERT INTO public.employees (
                location_id,
                employee_code,
                full_name,
                position,
                status,
                employee_status,
                archived,
                archived_at,
                created_at
            )
            SELECT
                st.location_id,
                st.therapist_code,
                st.full_name,
                st.specialization,
                COALESCE(NULLIF(LOWER(TRIM(st.status)), ''), 'active'),
                CASE
                    WHEN st.archived = 'true' THEN 'Archived'::text
                    WHEN COALESCE(NULLIF(LOWER(TRIM(st.status)), ''), 'active') = 'active' THEN 'Active'::text
                    ELSE 'Terminated'::text
                END,
                COALESCE(st.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN st.archived = 'true' THEN COALESCE(NULLIF(st.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                now()
            FROM public.staging_therapists st
            WHERE st.import_log_id = p_import_log_id AND st.is_valid = TRUE
            ON CONFLICT (location_id, employee_code) DO UPDATE
            SET
                full_name = EXCLUDED.full_name,
                position = EXCLUDED.position,
                status = EXCLUDED.status,
                employee_status = EXCLUDED.employee_status,
                archived = EXCLUDED.archived,
                archived_at = EXCLUDED.archived_at;

            -- Auto-create mapping table entries
            INSERT INTO public.employee_mapping (
                location_id,
                erp_employee_code,
                employee_id
            )
            SELECT
                e.location_id,
                e.employee_code,
                e.id
            FROM public.employees e
            WHERE e.location_id = v_location_id
            ON CONFLICT (location_id, erp_employee_code) DO NOTHING;

            DELETE FROM public.staging_therapists WHERE import_log_id = p_import_log_id;

        WHEN 'services' THEN
            -- Upsert staging_services -> services
            INSERT INTO public.services (
                location_id,
                service_code,
                name,
                category,
                default_price,
                archived,
                archived_at,
                created_at
            )
            SELECT
                ss.location_id,
                ss.service_code,
                ss.name,
                ss.category,
                COALESCE(NULLIF(ss.default_price, '')::numeric, 0.00),
                COALESCE(ss.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN ss.archived = 'true' THEN COALESCE(NULLIF(ss.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                now()
            FROM public.staging_services ss
            WHERE ss.import_log_id = p_import_log_id AND ss.is_valid = TRUE
            ON CONFLICT (location_id, service_code) DO UPDATE
            SET
                name = EXCLUDED.name,
                category = EXCLUDED.category,
                default_price = EXCLUDED.default_price,
                archived = EXCLUDED.archived,
                archived_at = EXCLUDED.archived_at;

            -- Auto-create mapping table entries
            INSERT INTO public.service_mapping (
                location_id,
                erp_service_code,
                service_id
            )
            SELECT
                s.location_id,
                s.service_code,
                s.id
            FROM public.services s
            WHERE s.location_id = v_location_id
            ON CONFLICT (location_id, erp_service_code) DO NOTHING;

            DELETE FROM public.staging_services WHERE import_log_id = p_import_log_id;

        WHEN 'appointments' THEN
            -- Update existing appointments that are archived
            UPDATE public.appointments a
            SET
                archived = COALESCE(sa.archived = 'true', FALSE),
                archived_at = CASE
                    WHEN sa.archived = 'true' THEN COALESCE(NULLIF(sa.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END
            FROM public.staging_appointments sa
            JOIN public.patients p ON p.location_id = sa.location_id AND LOWER(TRIM(p.patient_code)) = LOWER(TRIM(sa.patient_code))
            LEFT JOIN public.employee_mapping em ON em.location_id = sa.location_id AND LOWER(TRIM(em.erp_employee_code)) = LOWER(TRIM(sa.therapist_code))
            LEFT JOIN public.employees e ON e.location_id = sa.location_id AND LOWER(TRIM(e.employee_code)) = LOWER(TRIM(sa.therapist_code))
            WHERE sa.import_log_id = p_import_log_id AND sa.is_valid = TRUE
              AND a.location_id = sa.location_id
              AND a.patient_id = p.id
              AND a.employee_id = COALESCE(em.employee_id, e.id)
              AND a.scheduled_at = sa.scheduled_at::timestamp with time zone;

            -- Insert new appointments
            INSERT INTO public.appointments (
                location_id,
                patient_id,
                employee_id,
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
                COALESCE(em.employee_id, e.id) AS employee_id,
                COALESCE(sm.service_id, s.id) AS service_id,
                sa.scheduled_at::timestamp with time zone,
                NULLIF(sa.end_at, '')::timestamp with time zone,
                COALESCE(LOWER(TRIM(sa.status))::appointment_status, 'completed'::appointment_status),
                LOWER(COALESCE(NULLIF(TRIM(sa.patient_arrived), ''), 'false')) IN ('true', 't', 'yes', 'y', '1'),
                LOWER(COALESCE(NULLIF(TRIM(sa.did_not_arrive), ''), 'false')) IN ('true', 't', 'yes', 'y', '1'),
                NULLIF(sa.cancellation_time, '')::timestamp with time zone,
                COALESCE(sa.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN sa.archived = 'true' THEN COALESCE(NULLIF(sa.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                COALESCE(NULLIF(sa.revenue, '')::numeric, 0.00),
                p_import_log_id,
                now()
            FROM public.staging_appointments sa
            JOIN public.patients p ON p.location_id = sa.location_id AND LOWER(TRIM(p.patient_code)) = LOWER(TRIM(sa.patient_code))
            LEFT JOIN public.employee_mapping em ON em.location_id = sa.location_id AND LOWER(TRIM(em.erp_employee_code)) = LOWER(TRIM(sa.therapist_code))
            LEFT JOIN public.employees e ON e.location_id = sa.location_id AND LOWER(TRIM(e.employee_code)) = LOWER(TRIM(sa.therapist_code))
            LEFT JOIN public.service_mapping sm ON sm.location_id = sa.location_id AND LOWER(TRIM(sm.erp_service_code)) = LOWER(TRIM(sa.service_code))
            LEFT JOIN public.services s ON s.location_id = sa.location_id AND LOWER(TRIM(s.service_code)) = LOWER(TRIM(sa.service_code))
            WHERE sa.import_log_id = p_import_log_id AND sa.is_valid = TRUE
              AND NOT EXISTS (
                  SELECT 1 FROM public.appointments app
                  WHERE app.location_id = sa.location_id
                    AND app.patient_id = p.id
                    AND app.employee_id = COALESCE(em.employee_id, e.id)
                    AND app.scheduled_at = sa.scheduled_at::timestamp with time zone
              );

            DELETE FROM public.staging_appointments WHERE import_log_id = p_import_log_id;

        WHEN 'invoices' THEN
            -- Upsert staging_invoices -> invoices
            INSERT INTO public.invoices (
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
                COALESCE(si.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN si.archived = 'true' THEN COALESCE(NULLIF(si.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                p_import_log_id,
                now()
            FROM public.staging_invoices si
            JOIN public.patients p ON p.location_id = si.location_id AND LOWER(TRIM(p.patient_code)) = LOWER(TRIM(si.patient_code))
            LEFT JOIN LATERAL (
                SELECT a.id
                FROM public.appointments a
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

            DELETE FROM public.staging_invoices WHERE import_log_id = p_import_log_id;

            -- Update existing payments that correspond to these invoices
            UPDATE public.payments pay
            SET
                archived = COALESCE(sp.archived = 'true', FALSE),
                archived_at = CASE
                    WHEN sp.archived = 'true' THEN COALESCE(NULLIF(sp.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END
            FROM public.staging_payments sp
            JOIN public.invoices i ON i.location_id = sp.location_id AND LOWER(TRIM(i.invoice_number)) = LOWER(TRIM(sp.invoice_number))
            WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
              AND pay.location_id = sp.location_id
              AND pay.invoice_id = i.id
              AND pay.paid_at = sp.paid_at::timestamp with time zone
              AND pay.amount_paid = COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00);

            -- Insert new payments corresponding to these invoices
            INSERT INTO public.payments (
                location_id,
                invoice_id,
                amount_paid,
                payment_method,
                paid_at,
                archived,
                archived_at,
                import_log_id,
                created_at
            )
            SELECT
                sp.location_id,
                i.id AS invoice_id,
                COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00),
                sp.payment_method,
                sp.paid_at::timestamp with time zone,
                COALESCE(sp.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN sp.archived = 'true' THEN COALESCE(NULLIF(sp.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                p_import_log_id,
                now()
            FROM public.staging_payments sp
            JOIN public.invoices i ON i.location_id = sp.location_id AND LOWER(TRIM(i.invoice_number)) = LOWER(TRIM(sp.invoice_number))
            WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
              AND NOT EXISTS (
                  SELECT 1 FROM public.payments pay
                  WHERE pay.location_id = sp.location_id
                    AND pay.invoice_id = i.id
                    AND pay.paid_at = sp.paid_at::timestamp with time zone
                    AND pay.amount_paid = COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00)
              );

            DELETE FROM public.staging_payments WHERE import_log_id = p_import_log_id;

            -- Relink any invoice items imported before their invoice existed
            UPDATE public.invoice_items ii
            SET invoice_id = inv.id
            FROM public.invoices inv
            WHERE ii.location_id = inv.location_id
              AND ii.patient_id = inv.patient_id
              AND LOWER(TRIM(ii.invoice_number)) = LOWER(TRIM(inv.invoice_number))
              AND ii.location_id = v_location_id
              AND ii.invoice_id IS DISTINCT FROM inv.id;

        WHEN 'invoice_items' THEN
            -- Upsert staging_invoice_items -> invoice_items
            INSERT INTO public.invoice_items (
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
                COALESCE(sii.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN sii.archived = 'true' THEN COALESCE(NULLIF(sii.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                p_import_log_id,
                now()
            FROM public.staging_invoice_items sii
            JOIN public.patients p ON p.location_id = sii.location_id AND LOWER(TRIM(p.patient_code)) = LOWER(TRIM(sii.patient_code))
            LEFT JOIN public.invoices inv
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

            DELETE FROM public.staging_invoice_items WHERE import_log_id = p_import_log_id;

        WHEN 'payments' THEN
            -- Update existing payments that are archived
            UPDATE public.payments pay
            SET
                archived = COALESCE(sp.archived = 'true', FALSE),
                archived_at = CASE
                    WHEN sp.archived = 'true' THEN COALESCE(NULLIF(sp.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END
            FROM public.staging_payments sp
            JOIN public.invoices i ON i.location_id = sp.location_id AND LOWER(TRIM(i.invoice_number)) = LOWER(TRIM(sp.invoice_number))
            WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
              AND pay.location_id = sp.location_id
              AND pay.invoice_id = i.id
              AND pay.paid_at = sp.paid_at::timestamp with time zone
              AND pay.amount_paid = COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00);

            -- Insert new payments
            INSERT INTO public.payments (
                location_id,
                invoice_id,
                amount_paid,
                payment_method,
                paid_at,
                archived,
                archived_at,
                import_log_id,
                created_at
            )
            SELECT
                sp.location_id,
                i.id AS invoice_id,
                COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00),
                sp.payment_method,
                sp.paid_at::timestamp with time zone,
                COALESCE(sp.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN sp.archived = 'true' THEN COALESCE(NULLIF(sp.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                p_import_log_id,
                now()
            FROM public.staging_payments sp
            JOIN public.invoices i ON i.location_id = sp.location_id AND LOWER(TRIM(i.invoice_number)) = LOWER(TRIM(sp.invoice_number))
            WHERE sp.import_log_id = p_import_log_id AND sp.is_valid = TRUE
              AND NOT EXISTS (
                  SELECT 1 FROM public.payments pay
                  WHERE pay.location_id = sp.location_id
                    AND pay.invoice_id = i.id
                    AND pay.paid_at = sp.paid_at::timestamp with time zone
                    AND pay.amount_paid = COALESCE(NULLIF(sp.amount_paid, '')::numeric, 0.00)
              );

            DELETE FROM public.staging_payments WHERE import_log_id = p_import_log_id;

        WHEN 'package_usages' THEN
            -- Upsert staging_package_usages -> package_usages
            INSERT INTO public.package_usages (
                location_id,
                import_log_id,
                package_usage_id,
                package_usage,
                package_id,
                package_name,
                package_price,
                patient_code,
                patient_full_name,
                patient_first_name,
                patient_last_name,
                expired,
                package_purchased,
                quantity,
                used,
                remaining,
                purchased_at,
                transferred_at,
                expired_at,
                invoice_id_raw,
                invoice_number,
                appointment_date,
                practitioner,
                business,
                archived,
                archived_at,
                updated_at
            )
            SELECT
                spu.location_id,
                p_import_log_id,
                trim(spu.package_usage_id),
                NULLIF(trim(spu.package_usage), ''),
                NULLIF(trim(spu.package_id), ''),
                trim(spu.package_name),
                NULLIF(spu.package_price, '')::numeric,
                trim(spu.patient_code),
                trim(spu.patient_full_name),
                NULLIF(trim(spu.patient_first_name), ''),
                NULLIF(trim(spu.patient_last_name), ''),
                lower(trim(coalesce(spu.expired, ''))) IN ('true', 't', 'yes', 'y', '1', 'expired'),
                COALESCE(NULLIF(spu.package_purchased, '')::numeric, 0),
                COALESCE(NULLIF(spu.quantity, '')::numeric, 0),
                COALESCE(NULLIF(spu.used, '')::numeric, 0),
                COALESCE(NULLIF(spu.remaining, '')::numeric, 0),
                CASE WHEN lower(trim(coalesce(spu.purchased_at, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.purchased_at::timestamp with time zone END,
                CASE WHEN lower(trim(coalesce(spu.transferred_at, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.transferred_at::timestamp with time zone END,
                CASE WHEN lower(trim(coalesce(spu.expired_at, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.expired_at::timestamp with time zone END,
                NULLIF(trim(spu.invoice_id_raw), ''),
                NULLIF(trim(spu.invoice_number), ''),
                CASE WHEN lower(trim(coalesce(spu.appointment_date, ''))) IN ('', 'n/a', 'na') THEN NULL ELSE spu.appointment_date::timestamp with time zone END,
                NULLIF(trim(spu.practitioner), ''),
                trim(spu.business),
                COALESCE(spu.archived = 'true', FALSE) AS archived,
                CASE
                    WHEN spu.archived = 'true' THEN COALESCE(NULLIF(spu.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
                    ELSE NULL
                END AS archived_at,
                now()
            FROM public.staging_package_usages spu
            WHERE spu.import_log_id = p_import_log_id AND spu.is_valid = TRUE
            ON CONFLICT (location_id, package_usage_id) DO UPDATE
            SET
                import_log_id = EXCLUDED.import_log_id,
                package_usage = EXCLUDED.package_usage,
                package_id = EXCLUDED.package_id,
                package_name = EXCLUDED.package_name,
                package_price = EXCLUDED.package_price,
                patient_code = EXCLUDED.patient_code,
                patient_full_name = EXCLUDED.patient_full_name,
                patient_first_name = EXCLUDED.patient_first_name,
                patient_last_name = EXCLUDED.patient_last_name,
                expired = EXCLUDED.expired,
                package_purchased = EXCLUDED.package_purchased,
                quantity = EXCLUDED.quantity,
                used = EXCLUDED.used,
                remaining = EXCLUDED.remaining,
                purchased_at = EXCLUDED.purchased_at,
                transferred_at = EXCLUDED.transferred_at,
                expired_at = EXCLUDED.expired_at,
                invoice_id_raw = EXCLUDED.invoice_id_raw,
                invoice_number = EXCLUDED.invoice_number,
                appointment_date = EXCLUDED.appointment_date,
                practitioner = EXCLUDED.practitioner,
                business = EXCLUDED.business,
                archived = EXCLUDED.archived,
                archived_at = EXCLUDED.archived_at,
                updated_at = EXCLUDED.updated_at;

            DELETE FROM public.staging_package_usages WHERE import_log_id = p_import_log_id;

        ELSE
            RAISE EXCEPTION 'Unsupported import type: %', v_detected_type;
    END CASE;

    -- Update import log status to committed
    UPDATE public.import_logs
    SET status = 'committed'
    WHERE id = p_import_log_id;

    -- Refresh analytics views
    PERFORM public.refresh_analytics_views();

END;
$$;
