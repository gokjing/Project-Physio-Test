-- Add patient phone number support for imports and clients profile exports.

ALTER TABLE public.patients
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR(50);

ALTER TABLE public.staging_patients
    ADD COLUMN IF NOT EXISTS phone_number VARCHAR(50);

DO $$
BEGIN
    IF to_regprocedure('public.commit_import(uuid)') IS NOT NULL
       AND to_regprocedure('public.commit_import_without_patient_phone(uuid)') IS NULL THEN
        ALTER FUNCTION public.commit_import(UUID) RENAME TO commit_import_without_patient_phone;
    END IF;
END;
$$;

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
    SELECT status, detected_type, location_id, row_count
    INTO v_status, v_detected_type, v_location_id, v_row_count
    FROM public.import_logs
    WHERE id = p_import_log_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Import log session with ID % not found.', p_import_log_id;
    END IF;

    IF v_detected_type <> 'patients' THEN
        PERFORM public.commit_import_without_patient_phone(p_import_log_id);
        RETURN;
    END IF;

    IF v_status <> 'validated'::import_status THEN
        RAISE EXCEPTION 'Import session must be in "validated" status before committing. Current status is "%".', v_status;
    END IF;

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
        lower(trim(coalesce(sp.archived, ''))) IN ('archived', 'true', 't', 'yes', 'y', '1') AS archived,
        CASE
            WHEN lower(trim(coalesce(sp.archived, ''))) IN ('archived', 'true', 't', 'yes', 'y', '1')
                THEN COALESCE(NULLIF(sp.archived_at, '')::timestamp with time zone, timezone('utc'::text, now()))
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

    UPDATE public.import_logs
    SET status = 'committed'
    WHERE id = p_import_log_id;

    PERFORM public.refresh_analytics_views();
END;
$$;
