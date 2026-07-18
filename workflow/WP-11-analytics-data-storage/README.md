# WP-11 · Analytics Data Storage

**Status:** ⬜ Not started
**Depends on:** WP-10 (production data must exist to test views)

#### Tasks
- `[ ]` Review `docs/analytics_rules.md` before creating analytics views
- `[ ]` Confirm `monthly_targets` contains monthly revenue/session targets for analytics calculations
- `[ ]` Verify materialized views created correctly in WP-01 migrations
- `[ ]` Run `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_daily_summary` manually, confirm data
- `[ ]` Run `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_therapist_summary` manually, confirm data
- `[ ]` Run `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_partner_referrals` manually, confirm data
- `[ ]` Verify `refresh_analytics_views()` is called after commit in `commit_import.sql`
- `[ ]` Add `CONCURRENTLY` option confirmed (requires unique index on views — add if missing)

#### Acceptance Criteria
- All 3 materialized views return data after seed + commit
- Refresh function runs without error after a commit
