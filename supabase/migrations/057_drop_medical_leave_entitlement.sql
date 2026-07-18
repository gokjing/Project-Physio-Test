-- 057_drop_medical_leave_entitlement.sql
-- Medical leave no longer uses per-employee entitlement tracking.

ALTER TABLE employees
    DROP COLUMN IF EXISTS medical_leave_entitlement;
