-- 1. Merge "S Nandhini" (934ce261-395f-43e9-94be-ddb4dc0ffc8f) into "Nandhini Krisnan" (400e091d-e92c-4bc2-88d1-fe4af260d14f)

-- Update appointments
UPDATE public.appointments
SET employee_id = '400e091d-e92c-4bc2-88d1-fe4af260d14f'
WHERE employee_id = '934ce261-395f-43e9-94be-ddb4dc0ffc8f';

-- Update employee mappings
UPDATE public.employee_mapping
SET employee_id = '400e091d-e92c-4bc2-88d1-fe4af260d14f'
WHERE employee_id = '934ce261-395f-43e9-94be-ddb4dc0ffc8f';

-- Delete the duplicate "S Nandhini" employee record
DELETE FROM public.employees
WHERE id = '934ce261-395f-43e9-94be-ddb4dc0ffc8f';

-- 2. Set employee start dates to their first appointment date
UPDATE public.employees e
SET start_date = sub.first_appointment_date
FROM (
  SELECT employee_id, MIN(scheduled_at)::date AS first_appointment_date
  FROM public.appointments
  WHERE archived = false OR archived IS NULL
  GROUP BY employee_id
) sub
WHERE e.id = sub.employee_id AND e.start_date IS NULL;
