# WP-12 · Analytics Calculation Functions

**Status:** ⬜ Not started
**Depends on:** WP-11

#### Files to create
- `lib/analytics/helpers.ts`
- `lib/analytics/performance-overview.ts`
- `lib/analytics/daily-performance.ts`
- `lib/analytics/therapist-performance.ts`
- `types/analytics.ts`

#### Tasks
- `[ ]` Review the WP-12 section in `docs/analytics_rules.md` before implementing calculations
- `[ ]` Write `lib/analytics/helpers.ts`:
  - `getMTDRange(date)` → `{ from: start_of_month, to: date }`
  - `getYTDRange(date)` → `{ from: start_of_year, to: date }`
  - `countWorkingDays(appointments, therapistId, from, to)` → distinct days with sessions
- `[ ]` Define output types in `types/analytics.ts`: `PerformanceOverview`, `DailyPerformanceRow`, `TherapistPerformanceRow`
- `[ ]` Write `lib/analytics/performance-overview.ts`:
  - Query invoice/session analytics for YTD actual revenue and actual session count
  - Query targets/last FY comparison data for YTD target revenue, YTD target sessions, and last FY benchmark metrics
  - Compute YTD target achieved for revenue and sessions
  - Compute YTD averages: price per session, sessions per client, spending per client, purchases per client
  - Return monthly performance for gross revenue and sessions
  - Return distribution datasets: last FY package distribution, YTD package distribution, YTD customer profile, YTD referral sources
- `[ ]` Write `lib/analytics/daily-performance.ts`:
  - Query invoice/session analytics for the selected month-to-date range
  - Return MTD sales summary: actual sales, MTD target sales, full month target sales, percent target sales achieved
  - Return MTD performance by daily sales
  - Return MTD session summary: actual sessions, MTD target sessions, full month target sessions, percent target sessions achieved
  - Return MTD performance by daily sessions
- `[ ]` Write `lib/analytics/therapist-performance.ts`:
  - Query `mv_therapist_summary` for date range
  - Compute per therapist: `utilization_rate = completed / (working_days × 8) × 100`
  - Compute: `rebooking_rate = patients_with_>1_session / total_unique_patients × 100`

#### Acceptance Criteria
- Performance overview returns the agreed YTD revenue, session, average, benchmark, monthly, package, customer profile, and referral source datasets
- Daily performance returns the agreed MTD sales/session summary and daily trend datasets
- YTD values match manual SQL query on seed data
- Utilization rate for 40 completed sessions over 10 days = `40 / (10 × 8) × 100 = 50%`
- Rebooking rate computes correctly from seed data
