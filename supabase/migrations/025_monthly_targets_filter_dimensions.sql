-- 025_monthly_targets_filter_dimensions.sql
-- Make monthly targets match the analytics filter dimensions.

ALTER TABLE monthly_targets
    ADD COLUMN IF NOT EXISTS product_type VARCHAR(50),
    ADD COLUMN IF NOT EXISTS service_category VARCHAR(100);

UPDATE monthly_targets
SET
    product_type = COALESCE(product_type, 'service'),
    service_category = COALESCE(service_category, 'Physiotherapy'),
    updated_at = timezone('utc'::text, now())
WHERE product_type IS NULL
   OR service_category IS NULL;

ALTER TABLE monthly_targets
    ALTER COLUMN product_type SET DEFAULT 'service',
    ALTER COLUMN product_type SET NOT NULL;

ALTER TABLE monthly_targets
    DROP CONSTRAINT IF EXISTS unique_location_target_month;

ALTER TABLE monthly_targets
    DROP CONSTRAINT IF EXISTS unique_monthly_targets_filter;

DROP INDEX IF EXISTS unique_monthly_targets_filter;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'monthly_targets_product_type_valid'
    ) THEN
        ALTER TABLE monthly_targets
            ADD CONSTRAINT monthly_targets_product_type_valid
            CHECK (product_type IN ('service', 'product'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'monthly_targets_filter_dimension_valid'
    ) THEN
        ALTER TABLE monthly_targets
            ADD CONSTRAINT monthly_targets_filter_dimension_valid
            CHECK (
                (product_type = 'service' AND service_category IS NOT NULL)
                OR (product_type = 'product' AND service_category IS NULL)
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'unique_monthly_targets_filter'
    ) THEN
        ALTER TABLE monthly_targets
            ADD CONSTRAINT unique_monthly_targets_filter
            UNIQUE NULLS NOT DISTINCT (location_id, target_month, product_type, service_category);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_monthly_targets_location_month_filter
    ON monthly_targets (location_id, target_month, product_type, service_category);
