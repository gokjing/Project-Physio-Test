-- 005_staging_tables.sql
-- Create staging tables to ingest raw data before validation and mapping

-- 1. Staging Patients
CREATE TABLE IF NOT EXISTS staging_patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES import_logs(id) ON DELETE CASCADE,
    patient_code VARCHAR(255),
    first_name VARCHAR(255),
    last_name VARCHAR(255),
    date_of_birth VARCHAR(255), -- Keep as text to handle raw formatting safely
    gender VARCHAR(100),
    source_partner_name VARCHAR(255), -- To be matched with partners
    patient_acquired_at VARCHAR(255),
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Staging Therapists
CREATE TABLE IF NOT EXISTS staging_therapists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES import_logs(id) ON DELETE CASCADE,
    therapist_code VARCHAR(255),
    full_name VARCHAR(255),
    specialization VARCHAR(255),
    status VARCHAR(100),
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Staging Services
CREATE TABLE IF NOT EXISTS staging_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES import_logs(id) ON DELETE CASCADE,
    service_code VARCHAR(255),
    name VARCHAR(255),
    category VARCHAR(255),
    default_price VARCHAR(255), -- raw price string
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Staging Appointments
CREATE TABLE IF NOT EXISTS staging_appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES import_logs(id) ON DELETE CASCADE,
    patient_code VARCHAR(255), -- raw reference to map
    therapist_code VARCHAR(255), -- raw reference to map
    service_code VARCHAR(255), -- raw reference to map
    scheduled_at VARCHAR(255), -- raw datetime string
    status VARCHAR(100),
    revenue VARCHAR(255), -- raw numeric string
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Staging Invoices
CREATE TABLE IF NOT EXISTS staging_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES import_logs(id) ON DELETE CASCADE,
    patient_code VARCHAR(255), -- raw reference to map
    invoice_number VARCHAR(255),
    amount VARCHAR(255), -- raw numeric string
    issued_at VARCHAR(255), -- raw date/time string
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. Staging Payments
CREATE TABLE IF NOT EXISTS staging_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    import_log_id UUID NOT NULL REFERENCES import_logs(id) ON DELETE CASCADE,
    invoice_number VARCHAR(255), -- raw reference to map
    amount_paid VARCHAR(255), -- raw numeric string
    payment_method VARCHAR(255),
    paid_at VARCHAR(255), -- raw date/time string
    is_valid BOOLEAN DEFAULT TRUE NOT NULL,
    validation_errors JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
