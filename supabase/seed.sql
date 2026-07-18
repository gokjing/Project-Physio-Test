-- supabase/seed.sql
-- Seed data for testing and development

-- 1. Enable pgcrypto for password hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Insert Location
INSERT INTO locations (id, name, address, timezone, status)
VALUES (
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'Prime Motion Ipoh',
    '56, Jalan Kamaruddin Isa, Taman Fair Park, 31400 Ipoh, Perak, Malaysia',
    'Asia/Kuala_Lumpur',
    'active'
)
ON CONFLICT (id) DO NOTHING;

-- 3. Insert Supabase Auth User (for admin@primemotion.com / Admin2026!)
-- Insert only if it does not exist to prevent primary key violations
INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change
)
VALUES (
    '00000000-0000-0000-0000-000000000000',
    'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9',
    'authenticated',
    'authenticated',
    'admin@primemotion.com',
    crypt('Admin2026!', gen_salt('bf', 10)),
    timezone('utc'::text, now()),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    '{"full_name": "Super Admin"}'::jsonb,
    timezone('utc'::text, now()),
    timezone('utc'::text, now()),
    '',
    '',
    '',
    ''
)
ON CONFLICT (id) DO NOTHING;

-- 4. Create matching User Profile
INSERT INTO user_profiles (id, location_id, full_name, role, avatar_url)
VALUES (
    'a7c1e5b8-d218-4221-a1e1-e9458e0a29f9',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'Super Admin',
    'super_admin'::user_role,
    'https://api.dicebear.com/7.x/bottts/svg?seed=superadmin'
)
ON CONFLICT (id) DO NOTHING;

-- 5. Insert Sample Partners
INSERT INTO partners (id, location_id, company_name, industry, partner_type, status, website, notes)
VALUES 
(
    '8e1c667d-6f2e-4b47-b7d1-ec9e2cf4b9a3',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'HealthLink Referrals',
    'Healthcare',
    'Referral Network',
    'active',
    'https://healthlink.example.com',
    'Primary referral network for clinical patients.'
),
(
    '1a4c889f-2c3d-4e5f-a6b7-c8d9e0f1a2b3',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'Avenue Corporate Care',
    'Corporate Wellness',
    'Corporate Partner',
    'active',
    'https://avenuecare.example.com',
    'Manages workplace health programs.'
)
ON CONFLICT (id) DO NOTHING;

-- 6. Insert Sample Contacts
INSERT INTO contacts (id, location_id, partner_id, first_name, last_name, email, phone, job_title, status)
VALUES
(
    '125c44d7-1b2a-43d9-9e8c-8f7e6d5c4b3a',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    '8e1c667d-6f2e-4b47-b7d1-ec9e2cf4b9a3',
    'Sarah',
    'Jenkins',
    'sarah.jenkins@healthlink.example.com',
    '+65 9123 4567',
    'Referral Coordinator',
    'active'
),
(
    '987c65b4-3a2b-41d9-9e8c-7f6e5d4c3b2a',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    '1a4c889f-2c3d-4e5f-a6b7-c8d9e0f1a2b3',
    'David',
    'Tan',
    'david.tan@avenuecare.example.com',
    '+65 9876 5432',
    'Corporate Account Manager',
    'active'
)
ON CONFLICT (id) DO NOTHING;

-- 7. Insert Sample Therapists / Employees
DO $$
BEGIN
    IF to_regclass('public.employees') IS NOT NULL THEN
        INSERT INTO employees (id, location_id, employee_code, full_name, position, status, employee_status)
        VALUES
        (
            '333c11d2-1a2b-43d9-9e8c-8f7e6d5c4b3a',
            'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
            'TH001',
            'Dr. Evelyn Rogers',
            'Physiotherapy',
            'active',
            'Active'
        ),
        (
            '444c22e3-2b3c-44d9-ae8c-9f8e7d6c5b4a',
            'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
            'TH002',
            'Michael Chen',
            'Sports Rehabilitation',
            'active',
            'Active'
        )
        ON CONFLICT (id) DO NOTHING;
    ELSE
        INSERT INTO therapists (id, location_id, therapist_code, full_name, specialization, status)
        VALUES
        (
            '333c11d2-1a2b-43d9-9e8c-8f7e6d5c4b3a',
            'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
            'TH001',
            'Dr. Evelyn Rogers',
            'Physiotherapy',
            'active'
        ),
        (
            '444c22e3-2b3c-44d9-ae8c-9f8e7d6c5b4a',
            'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
            'TH002',
            'Michael Chen',
            'Sports Rehabilitation',
            'active'
        )
        ON CONFLICT (id) DO NOTHING;
    END IF;
END$$;

-- 8. Insert Sample Services
INSERT INTO services (id, location_id, service_code, name, category, default_price)
VALUES
(
    '555c33f4-3b4c-45d9-be8c-0f9e8d7c6b5a',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'SRV01',
    'Initial Physiotherapy Assessment',
    'Assessment',
    120.00
),
(
    '666c44f5-4b5c-46d9-ce8c-1f0e9d8c7b6a',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'SRV02',
    'Follow-up Treatment Session',
    'Treatment',
    95.00
)
ON CONFLICT (id) DO NOTHING;

-- 9. Insert Sample Patients
INSERT INTO patients (id, location_id, patient_code, first_name, last_name, date_of_birth, gender, source_partner_id)
VALUES
(
    '777c55f6-5b6c-47d9-de8c-2f1e0d9c8b7a',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'PT10001',
    'John',
    'Doe',
    '1985-05-15',
    'Male',
    '8e1c667d-6f2e-4b47-b7d1-ec9e2cf4b9a3'
),
(
    '888c66f7-6b7c-48d9-ee8c-3f2e1d0c9b8a',
    'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
    'PT10002',
    'Jane',
    'Smith',
    '1990-11-23',
    'Female',
    '1a4c889f-2c3d-4e5f-a6b7-c8d9e0f1a2b3'
)
ON CONFLICT (id) DO NOTHING;

-- 10. (Mock Appointments, Invoices, and Payments removed to prevent fake active revenue)

-- 13. Refresh Materialized Views to capture seeded data
SELECT refresh_analytics_views();
