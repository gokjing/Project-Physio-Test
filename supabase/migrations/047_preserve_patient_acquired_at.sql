-- 047_preserve_patient_acquired_at.sql
-- Patient CSV imports map ERP "Created At" into patients.patient_acquired_at.
-- Preserve an existing acquired date when later patient imports omit Created At.

CREATE OR REPLACE FUNCTION preserve_patient_acquired_at()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.patient_acquired_at IS NULL AND OLD.patient_acquired_at IS NOT NULL THEN
        NEW.patient_acquired_at := OLD.patient_acquired_at;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_preserve_patient_acquired_at ON patients;

CREATE TRIGGER trg_preserve_patient_acquired_at
BEFORE UPDATE OF patient_acquired_at ON patients
FOR EACH ROW
EXECUTE FUNCTION preserve_patient_acquired_at();
