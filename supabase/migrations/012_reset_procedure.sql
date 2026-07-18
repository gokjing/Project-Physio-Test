-- 012_reset_procedure.sql
-- Create a stored procedure to safely truncate all public data tables in cascade for testing/resetting purposes

CREATE OR REPLACE FUNCTION reset_database_data()
RETURNS VOID SECURITY DEFINER AS $$
BEGIN
    -- Truncate all custom public tables using CASCADE to clean all foreign-key related tables automatically
    TRUNCATE TABLE 
        locations,
        user_profiles,
        import_logs,
        audit_logs,
        partners,
        contacts,
        crm_opportunities,
        crm_activities,
        crm_tasks,
        crm_notes,
        crm_documents,
        services,
        therapists,
        patients,
        appointments,
        invoices,
        payments,
        staging_patients,
        staging_therapists,
        staging_services,
        staging_appointments,
        staging_invoices,
        staging_payments,
        partner_mapping,
        contact_mapping,
        service_mapping,
        therapist_mapping
    CASCADE;
END;
$$ LANGUAGE plpgsql;
