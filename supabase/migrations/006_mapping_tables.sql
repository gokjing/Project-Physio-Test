-- 006_mapping_tables.sql
-- Create mapping tables to map ERP codes/names to internal DB IDs

-- 1. Partner Mapping Table
CREATE TABLE IF NOT EXISTS partner_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    erp_partner_name VARCHAR(255) NOT NULL,
    partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_location_erp_partner UNIQUE (location_id, erp_partner_name)
);

-- 2. Contact Mapping Table
CREATE TABLE IF NOT EXISTS contact_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    erp_contact_ref VARCHAR(255) NOT NULL, -- raw ERP reference
    contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_location_erp_contact UNIQUE (location_id, erp_contact_ref)
);

-- 3. Service Mapping Table
CREATE TABLE IF NOT EXISTS service_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    erp_service_code VARCHAR(255) NOT NULL,
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_location_erp_service UNIQUE (location_id, erp_service_code)
);

-- 4. Therapist Mapping Table
DO $$
BEGIN
    IF to_regclass('public.employee_mapping') IS NULL AND to_regclass('public.therapist_mapping') IS NULL THEN
        CREATE TABLE therapist_mapping (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
            erp_therapist_code VARCHAR(255) NOT NULL,
            therapist_id UUID NOT NULL REFERENCES therapists(id) ON DELETE CASCADE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
            CONSTRAINT unique_location_erp_therapist UNIQUE (location_id, erp_therapist_code)
        );
    END IF;
END$$;
