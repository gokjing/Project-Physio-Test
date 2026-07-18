-- 004_analytics_tables.sql
-- Create analytics tables: services, therapists, patients, appointments, invoices, payments

-- 1. Enums
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'appointment_status') THEN
        CREATE TYPE appointment_status AS ENUM ('completed', 'cancelled', 'no_show');
    END IF;
END$$;

-- 2. Services Table
CREATE TABLE IF NOT EXISTS services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    service_code VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    default_price NUMERIC(15, 2) DEFAULT 0.00 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_location_service_code UNIQUE (location_id, service_code)
);

-- 3. Therapists Table
DO $$
BEGIN
    IF to_regclass('public.employees') IS NULL AND to_regclass('public.therapists') IS NULL THEN
        CREATE TABLE therapists (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
            therapist_code VARCHAR(100) NOT NULL,
            full_name VARCHAR(255) NOT NULL,
            specialization VARCHAR(255),
            status VARCHAR(50) DEFAULT 'active' NOT NULL, -- 'active', 'inactive'
            created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
            CONSTRAINT unique_location_therapist_code UNIQUE (location_id, therapist_code)
        );
    END IF;
END$$;

-- 4. Patients Table
CREATE TABLE IF NOT EXISTS patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    patient_code VARCHAR(100) NOT NULL,
    first_name VARCHAR(150) NOT NULL,
    last_name VARCHAR(150) NOT NULL,
    date_of_birth DATE,
    gender VARCHAR(50),
    source_partner_id UUID REFERENCES partners(id) ON DELETE SET NULL,
    patient_acquired_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_location_patient_code UNIQUE (location_id, patient_code)
);

-- 5. Appointments Table
CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    therapist_id UUID REFERENCES therapists(id) ON DELETE SET NULL,
    service_id UUID REFERENCES services(id) ON DELETE SET NULL,
    scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status appointment_status DEFAULT 'completed'::appointment_status NOT NULL,
    revenue NUMERIC(15, 2) DEFAULT 0.00 NOT NULL,
    import_log_id UUID REFERENCES import_logs(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. Invoices Table
CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    invoice_number VARCHAR(100) NOT NULL,
    amount NUMERIC(15, 2) DEFAULT 0.00 NOT NULL,
    issued_at TIMESTAMP WITH TIME ZONE NOT NULL,
    import_log_id UUID REFERENCES import_logs(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_location_invoice_number UNIQUE (location_id, invoice_number)
);

-- 7. Payments Table
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    amount_paid NUMERIC(15, 2) DEFAULT 0.00 NOT NULL,
    payment_method VARCHAR(100), -- 'cash', 'card', 'transfer', etc.
    paid_at TIMESTAMP WITH TIME ZONE NOT NULL,
    import_log_id UUID REFERENCES import_logs(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);
