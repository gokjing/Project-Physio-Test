-- Update KAM MEI YEE appointment on 12/06/2026 to mark patient arrived as true
UPDATE appointments
SET patient_arrived = true
WHERE id = '36d7fd0f-3f79-4fbb-b707-97124110d2e5';
