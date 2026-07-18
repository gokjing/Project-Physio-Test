-- 015_backend_completion.sql
-- Finish role fallbacks and materialized-view refresh support on deployed databases.

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        CASE
            WHEN auth.jwt() ->> 'role' IN ('super_admin', 'admin', 'manager', 'staff')
                THEN auth.jwt() ->> 'role'
        END,
        (SELECT up.role::text FROM public.user_profiles up WHERE up.id = auth.uid())
    ) = 'super_admin';
$$;

CREATE OR REPLACE FUNCTION public.user_location_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        NULLIF(auth.jwt() ->> 'location_id', '')::uuid,
        (SELECT up.location_id FROM public.user_profiles up WHERE up.id = auth.uid())
    );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        CASE
            WHEN auth.jwt() ->> 'role' IN ('super_admin', 'admin', 'manager', 'staff')
                THEN auth.jwt() ->> 'role'
        END,
        (SELECT up.role::text FROM public.user_profiles up WHERE up.id = auth.uid())
    );
$$;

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

DROP POLICY IF EXISTS "Users can view invoice items for their location" ON invoice_items;
CREATE POLICY "Users can view invoice items for their location"
    ON invoice_items FOR SELECT
    USING (
        location_id = public.user_location_id()
        OR public.is_super_admin()
    );

DROP INDEX IF EXISTS mv_sales_sessions_daily_unique_idx;
CREATE UNIQUE INDEX mv_sales_sessions_daily_unique_idx
    ON mv_sales_sessions_daily (location_id, date, dashboard_category, service_category);
