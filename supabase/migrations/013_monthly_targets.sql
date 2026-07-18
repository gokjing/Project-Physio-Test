-- 013_monthly_targets.sql
-- Store business targets used by analytics dashboards.

CREATE TABLE IF NOT EXISTS monthly_targets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    target_month DATE NOT NULL,
    target_revenue NUMERIC(15, 2),
    target_sessions INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT monthly_targets_month_start CHECK (target_month = date_trunc('month', target_month)::date),
    CONSTRAINT monthly_targets_non_negative_revenue CHECK (target_revenue IS NULL OR target_revenue >= 0),
    CONSTRAINT monthly_targets_non_negative_sessions CHECK (target_sessions IS NULL OR target_sessions >= 0),
    CONSTRAINT unique_location_target_month UNIQUE (location_id, target_month)
);

CREATE INDEX IF NOT EXISTS idx_monthly_targets_location_month
    ON monthly_targets (location_id, target_month);

ALTER TABLE monthly_targets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view monthly targets for their location" ON monthly_targets;
CREATE POLICY "Users can view monthly targets for their location"
    ON monthly_targets FOR SELECT
    USING (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    );

DROP POLICY IF EXISTS "Admins can manage monthly targets for their location" ON monthly_targets;
CREATE POLICY "Admins can manage monthly targets for their location"
    ON monthly_targets FOR ALL
    USING (
        (
            location_id = public.user_location_id()
            AND public.current_user_role() IN ('admin', 'manager')
        )
        OR public.is_super_admin()
    )
    WITH CHECK (
        (
            location_id = public.user_location_id()
            AND public.current_user_role() IN ('admin', 'manager')
        )
        OR public.is_super_admin()
    );

DO $$
BEGIN
    -- Ensure the default location exists to satisfy foreign key constraint
    INSERT INTO locations (id, name, address, timezone, status)
    VALUES ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', 'Prime Motion Ipoh', '56, Jalan Kamaruddin Isa, Taman Fair Park, 31400 Ipoh, Perak, Malaysia', 'Asia/Kuala_Lumpur', 'active')
    ON CONFLICT (id) DO NOTHING;

    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'unique_monthly_targets_filter'
    ) THEN
        EXECUTE 'INSERT INTO monthly_targets (location_id, target_month, target_revenue, target_sessions, product_type, service_category)
        VALUES
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-01-01'', 7692.00, 76, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-02-01'', 13564.00, 147, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-03-01'', 8729.00, 101, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-04-01'', 13012.00, 142, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-05-01'', 16100.00, 175, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-06-01'', 15266.00, 166, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-07-01'', 17405.00, 190, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-08-01'', 17544.00, 191, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-09-01'', 20683.00, 225, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-10-01'', 21821.00, 238, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-11-01'', 30291.00, 330, ''service'', ''Physiotherapy''),
            (''d3b07384-d113-4956-a5d6-ec24d36ef5c3'', ''2026-12-01'', 32782.00, 357, ''service'', ''Physiotherapy'')
        ON CONFLICT (location_id, target_month, product_type, service_category)
        DO UPDATE SET
            target_revenue = EXCLUDED.target_revenue,
            target_sessions = EXCLUDED.target_sessions,
            updated_at = timezone(''utc''::text, now())';
    ELSE
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'unique_location_target_month'
        ) THEN
            ALTER TABLE monthly_targets ADD CONSTRAINT unique_location_target_month UNIQUE (location_id, target_month);
        END IF;

        INSERT INTO monthly_targets (location_id, target_month, target_revenue, target_sessions)
        VALUES
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-01-01', 7692.00, 76),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-02-01', 13564.00, 147),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-03-01', 8729.00, 101),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-04-01', 13012.00, 142),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-05-01', 16100.00, 175),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-06-01', 15266.00, 166),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-07-01', 17405.00, 190),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-08-01', 17544.00, 191),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-09-01', 20683.00, 225),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-10-01', 21821.00, 238),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-11-01', 30291.00, 330),
            ('d3b07384-d113-4956-a5d6-ec24d36ef5c3', '2026-12-01', 32782.00, 357)
        ON CONFLICT (location_id, target_month)
        DO UPDATE SET
            target_revenue = EXCLUDED.target_revenue,
            target_sessions = EXCLUDED.target_sessions,
            updated_at = timezone('utc'::text, now());
    END IF;
END$$;
