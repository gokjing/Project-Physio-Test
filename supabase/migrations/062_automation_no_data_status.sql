-- 062_automation_no_data_status.sql
-- Allow explicit no-data review states for MedicalMet daily exports.

ALTER TABLE automation_run_files
    DROP CONSTRAINT IF EXISTS automation_run_file_status_check;

ALTER TABLE automation_run_files
    ADD CONSTRAINT automation_run_file_status_check
    CHECK (status IN (
        'pending',
        'downloaded',
        'uploaded',
        'validated',
        'no_data_review',
        'no_data_approved',
        'blocked',
        'committed',
        'failed'
    ));
