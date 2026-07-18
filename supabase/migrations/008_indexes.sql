-- 008_indexes.sql
-- Create database indexes for optimal query performance

-- 1. Locations Index
CREATE INDEX IF NOT EXISTS idx_locations_status ON locations(status);

-- 2. User Profiles Indexes
CREATE INDEX IF NOT EXISTS idx_user_profiles_location_id ON user_profiles(location_id);
CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON user_profiles(role);

-- 3. Import Logs Indexes
CREATE INDEX IF NOT EXISTS idx_import_logs_location_id ON import_logs(location_id);
CREATE INDEX IF NOT EXISTS idx_import_logs_user_id ON import_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_import_logs_status ON import_logs(status);
CREATE INDEX IF NOT EXISTS idx_import_logs_created_at ON import_logs(created_at);

-- 4. Audit Logs Indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_location_id ON audit_logs(location_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_table_record ON audit_logs(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

-- 5. Partners Indexes
CREATE INDEX IF NOT EXISTS idx_partners_location_id ON partners(location_id);
CREATE INDEX IF NOT EXISTS idx_partners_status ON partners(status);
CREATE INDEX IF NOT EXISTS idx_partners_industry ON partners(industry);
CREATE INDEX IF NOT EXISTS idx_partners_type ON partners(partner_type);

-- 6. Contacts Indexes
CREATE INDEX IF NOT EXISTS idx_contacts_location_id ON contacts(location_id);
CREATE INDEX IF NOT EXISTS idx_contacts_partner_id ON contacts(partner_id);
CREATE INDEX IF NOT EXISTS idx_contacts_status ON contacts(status);

-- 7. Opportunities Indexes
CREATE INDEX IF NOT EXISTS idx_opportunities_location_id ON crm_opportunities(location_id);
CREATE INDEX IF NOT EXISTS idx_opportunities_partner_id ON crm_opportunities(partner_id);
CREATE INDEX IF NOT EXISTS idx_opportunities_contact_id ON crm_opportunities(contact_id);
CREATE INDEX IF NOT EXISTS idx_opportunities_stage ON crm_opportunities(stage);
CREATE INDEX IF NOT EXISTS idx_opportunities_expected_close ON crm_opportunities(expected_close_date);

-- 8. Activities Indexes
CREATE INDEX IF NOT EXISTS idx_activities_location_id ON crm_activities(location_id);
CREATE INDEX IF NOT EXISTS idx_activities_partner_id ON crm_activities(partner_id);
CREATE INDEX IF NOT EXISTS idx_activities_contact_id ON crm_activities(contact_id);
CREATE INDEX IF NOT EXISTS idx_activities_opportunity_id ON crm_activities(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_activities_time_range ON crm_activities(start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_activities_type ON crm_activities(type);

-- 9. Tasks Indexes
CREATE INDEX IF NOT EXISTS idx_crm_tasks_location_id ON crm_tasks(location_id);
CREATE INDEX IF NOT EXISTS idx_crm_tasks_partner_id ON crm_tasks(partner_id);
CREATE INDEX IF NOT EXISTS idx_crm_tasks_assigned_to ON crm_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_crm_tasks_status ON crm_tasks(status);
CREATE INDEX IF NOT EXISTS idx_crm_tasks_due_date ON crm_tasks(due_date);

-- 10. Notes Indexes
CREATE INDEX IF NOT EXISTS idx_crm_notes_location_id ON crm_notes(location_id);
CREATE INDEX IF NOT EXISTS idx_crm_notes_entities ON crm_notes(partner_id, contact_id, opportunity_id);

-- 11. Documents Indexes
CREATE INDEX IF NOT EXISTS idx_crm_documents_location_id ON crm_documents(location_id);
CREATE INDEX IF NOT EXISTS idx_crm_documents_entities ON crm_documents(partner_id, contact_id, opportunity_id);

-- 12. Services Indexes
CREATE INDEX IF NOT EXISTS idx_services_location_id ON services(location_id);

-- 13. Therapists Indexes
DO $$
BEGIN
    IF to_regclass('public.therapists') IS NOT NULL THEN
        CREATE INDEX IF NOT EXISTS idx_therapists_location_id ON therapists(location_id);
        CREATE INDEX IF NOT EXISTS idx_therapists_status ON therapists(status);
    END IF;
END$$;

-- 14. Patients Indexes
CREATE INDEX IF NOT EXISTS idx_patients_location_id ON patients(location_id);
CREATE INDEX IF NOT EXISTS idx_patients_partner_id ON patients(source_partner_id);
CREATE INDEX IF NOT EXISTS idx_patients_gender ON patients(gender);

-- 15. Appointments Indexes
CREATE INDEX IF NOT EXISTS idx_appointments_location_id ON appointments(location_id);
CREATE INDEX IF NOT EXISTS idx_appointments_patient_id ON appointments(patient_id);
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'appointments' 
          AND column_name = 'therapist_id'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_appointments_therapist_id ON appointments(therapist_id);
    END IF;
END$$;
CREATE INDEX IF NOT EXISTS idx_appointments_service_id ON appointments(service_id);
CREATE INDEX IF NOT EXISTS idx_appointments_scheduled_at ON appointments(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);

-- 16. Invoices Indexes
CREATE INDEX IF NOT EXISTS idx_invoices_location_id ON invoices(location_id);
CREATE INDEX IF NOT EXISTS idx_invoices_patient_id ON invoices(patient_id);
CREATE INDEX IF NOT EXISTS idx_invoices_appointment_id ON invoices(appointment_id);
CREATE INDEX IF NOT EXISTS idx_invoices_issued_at ON invoices(issued_at);

-- 17. Payments Indexes
CREATE INDEX IF NOT EXISTS idx_payments_location_id ON payments(location_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_paid_at ON payments(paid_at);

-- 18. Staging Indexes (essential to prevent staging joins from being slow during validation)
CREATE INDEX IF NOT EXISTS idx_staging_patients_import ON staging_patients(import_log_id, is_valid);
CREATE INDEX IF NOT EXISTS idx_staging_therapists_import ON staging_therapists(import_log_id, is_valid);
CREATE INDEX IF NOT EXISTS idx_staging_services_import ON staging_services(import_log_id, is_valid);
CREATE INDEX IF NOT EXISTS idx_staging_appointments_import ON staging_appointments(import_log_id, is_valid);
CREATE INDEX IF NOT EXISTS idx_staging_invoices_import ON staging_invoices(import_log_id, is_valid);
CREATE INDEX IF NOT EXISTS idx_staging_payments_import ON staging_payments(import_log_id, is_valid);
