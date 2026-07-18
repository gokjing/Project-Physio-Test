-- 082_normalize_archived_marker.sql
-- ERP exports should only show active rows where "Archived?" is blank.
-- Normalize any nonblank staging archived marker to true before commit.

CREATE OR REPLACE FUNCTION public.normalize_staging_archived_marker()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NULLIF(trim(COALESCE(NEW.archived, '')), '') IS NULL THEN
        NEW.archived := NULL;
    ELSE
        NEW.archived := 'true';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS normalize_staging_patients_archived_marker ON public.staging_patients;
CREATE TRIGGER normalize_staging_patients_archived_marker
    BEFORE INSERT OR UPDATE ON public.staging_patients
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_staging_archived_marker();

DROP TRIGGER IF EXISTS normalize_staging_appointments_archived_marker ON public.staging_appointments;
CREATE TRIGGER normalize_staging_appointments_archived_marker
    BEFORE INSERT OR UPDATE ON public.staging_appointments
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_staging_archived_marker();

DROP TRIGGER IF EXISTS normalize_staging_invoices_archived_marker ON public.staging_invoices;
CREATE TRIGGER normalize_staging_invoices_archived_marker
    BEFORE INSERT OR UPDATE ON public.staging_invoices
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_staging_archived_marker();

DROP TRIGGER IF EXISTS normalize_staging_invoice_items_archived_marker ON public.staging_invoice_items;
CREATE TRIGGER normalize_staging_invoice_items_archived_marker
    BEFORE INSERT OR UPDATE ON public.staging_invoice_items
    FOR EACH ROW
    EXECUTE FUNCTION public.normalize_staging_archived_marker();

DO $$
BEGIN
    IF to_regclass('public.staging_package_usages') IS NOT NULL THEN
        DROP TRIGGER IF EXISTS normalize_staging_package_usages_archived_marker ON public.staging_package_usages;
        CREATE TRIGGER normalize_staging_package_usages_archived_marker
            BEFORE INSERT OR UPDATE ON public.staging_package_usages
            FOR EACH ROW
            EXECUTE FUNCTION public.normalize_staging_archived_marker();
    END IF;
END;
$$;

UPDATE public.staging_patients
SET archived = CASE WHEN NULLIF(trim(COALESCE(archived, '')), '') IS NULL THEN NULL ELSE 'true' END;

UPDATE public.staging_appointments
SET archived = CASE WHEN NULLIF(trim(COALESCE(archived, '')), '') IS NULL THEN NULL ELSE 'true' END;

UPDATE public.staging_invoices
SET archived = CASE WHEN NULLIF(trim(COALESCE(archived, '')), '') IS NULL THEN NULL ELSE 'true' END;

UPDATE public.staging_invoice_items
SET archived = CASE WHEN NULLIF(trim(COALESCE(archived, '')), '') IS NULL THEN NULL ELSE 'true' END;

DO $$
BEGIN
    IF to_regclass('public.staging_package_usages') IS NOT NULL THEN
        UPDATE public.staging_package_usages
        SET archived = CASE WHEN NULLIF(trim(COALESCE(archived, '')), '') IS NULL THEN NULL ELSE 'true' END;
    END IF;
END;
$$;
