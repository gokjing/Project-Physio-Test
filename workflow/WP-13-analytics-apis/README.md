# WP-13 · Analytics APIs

**Status:** ⬜ Not started
**Depends on:** WP-12

#### Files to create
- `lib/validations/analytics.ts`
- `app/api/analytics/performance-overview/route.ts`
- `app/api/analytics/daily-performance/route.ts`
- `app/api/analytics/therapist-performance/route.ts`

#### Tasks
- `[ ]` Review the WP-13 section in `docs/analytics_rules.md` before implementing API contracts
- `[ ]` Write `lib/validations/analytics.ts`:
  - `PerformanceQuerySchema`: `{ from?, to?, location_id? }`
  - `DailyPerformanceQuerySchema`: `{ from, to, location_id? }`
  - `TherapistQuerySchema`: `{ from, to, location_id?, therapist_id? }`
- `[ ]` Write `GET /api/analytics/performance-overview/route.ts`
  - Parse + validate query params
  - Call `getPerformanceOverview(locationId, dateRange)`
  - Return full `PerformanceOverview` object with revenue/session YTD actuals, YTD targets, achieved rates, YTD averages, last FY benchmark averages, monthly revenue/sessions, package distribution, customer profile, and referral source datasets
- `[ ]` Write `GET /api/analytics/daily-performance/route.ts`
  - Parse + validate query params
  - Call `getDailyPerformance(locationId, dateRange)`
  - Return `DailyPerformance` object with MTD actual/target/month target sales, sales target achieved, daily sales trend, MTD actual/target/month target sessions, sessions target achieved, and daily sessions trend
- `[ ]` Write `GET /api/analytics/therapist-performance/route.ts`
  - Parse + validate query params
  - Call `getTherapistPerformance(locationId, dateRange, therapistId?)`
  - Return `TherapistPerformanceRow[]`

#### Acceptance Criteria
- All 3 endpoints return correct data shape
- `?location_id` filter works correctly (super_admin can query any)
- Invalid date params return Zod validation error with `400`

---

## Phase 5 — Cross-Cutting
