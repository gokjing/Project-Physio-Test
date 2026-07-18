-- 035_populate_employee_mapping.sql
-- Populate employee mapping table and update employee positions/departments to match practitioner meta.

-- 1. Insert initial mappings for existing employees
INSERT INTO employee_mapping (location_id, erp_employee_code, employee_id)
SELECT location_id, employee_code, id
FROM employees
ON CONFLICT (location_id, erp_employee_code) DO NOTHING;

-- 2. Update positions and departments to align with Therapist Performance definitions
UPDATE employees SET position = 'Senior Therapist', department = 'Physiotherapy' WHERE full_name = 'Shalini Naga Rathnam';
UPDATE employees SET position = 'Senior Therapist', department = 'Sports Therapy' WHERE full_name = 'Zahirah Amran';
UPDATE employees SET position = 'Therapist', department = 'Physiotherapy' WHERE full_name = 'Nur Siti Eissya';
UPDATE employees SET position = 'Therapist', department = 'Acupuncture' WHERE full_name = 'S Nandhini';
UPDATE employees SET position = 'Doctor', department = 'Acupuncture' WHERE full_name = 'Nandhini Krisnan';
UPDATE employees SET position = 'Therapist', department = 'Sports Therapy' WHERE full_name = 'Muhammad Izzat';
UPDATE employees SET position = 'Therapist', department = 'Physiotherapy' WHERE full_name = 'Nurul Ishtimal';
UPDATE employees SET position = 'Therapist', department = 'Sports Therapy' WHERE full_name = 'Azman Ariff';
