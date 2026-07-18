# Prime Motion â€” Backend Workflow Tracker

> **How to use this file:** Each work package (WP) is self-contained. When starting a WP, open only its section. Mark tasks `[/]` when in progress, `[x]` when done. Update the status badge at the top of each WP.

---

## Progress Summary

| Phase | WP | Title | Status |
|---|---|---|---|
| 1 | WP-01 | Database Schema | âœ… Completed |
| 1 | WP-02 | Supabase Setup | âœ… Completed |
| 1 | WP-03 | Auth & User Roles | âœ… Completed |
| 2 | CRM-01 | CRM Overview | Completed |
| 2 | CRM-02 | Partners Hub | Completed |
| 2 | CRM-03 | Pipeline | Completed |
| 2 | CRM-04 | Calendar | Completed |
| 2 | CRM-05 | Referral Performance | Completed |
| 3 | WP-09 | Import: Upload & Preview | âœ… Completed |
| 3 | WP-10 | Import: Validate & Commit | âœ… Completed |
| 3 | WP-14 | Import: Mapping | âœ… Completed |
| 4 | WP-11 | Analytics Data Storage | âœ… Completed |
| 4 | WP-12 | Analytics Calculations | âœ… Completed |
| 4 | WP-13 | Analytics APIs | âœ… Completed |
| 5 | WP-16 | Audit Logs & Permissions | âœ… Completed |
| 5 | WP-17 | Optimization | âœ… Completed |
| 6 | WP-18 | Login Page & Access Gate | âœ… Completed |
| 7 | WP-19 | Documents | âœ… Completed |
| 7 | WP-20 | Clinics | âœ… Completed |

---

## Phase 1 â€” Foundation

---

### WP-01 Â· Database Schema
**Status:** âœ… Completed
**Depends on:** Nothing â€” start here
**Blocks:** WP-02, WP-03, CRM-01 through CRM-05

#### Scope
Write all PostgreSQL migration files. No application code in this WP â€” pure SQL only.

#### Tasks
- `[x]` Create `supabase/migrations/001_locations.sql`
  - `id`, `name`, `address`, `timezone`, `status`, `created_at`
- `[x]` Create `supabase/migrations/002_system_tables.sql`
  - `user_profiles`: id, location_id, full_name, role (enum), avatar_url, created_at
  - `import_logs`: id, location_id, user_id, file_name, detected_type, status (enum), row_count, error_summary (jsonb), created_at
  - `audit_logs`: id, location_id, user_id, action, table_name, record_id, old_data (jsonb), new_data (jsonb), created_at
- `[x]` Create `supabase/migrations/003_crm_tables.sql`
  - `partners`: id, location_id, company_name, industry, partner_type, status, address, website, notes, created_by, created_at, updated_at
  - `contacts`: id, location_id, partner_id (FK), first_name, last_name, email, phone, job_title, status, notes, created_by, created_at, updated_at
  - `crm_activities`: id, location_id, title, type (enum), status, start_time, end_time, location_text, notes, partner_id (FK), contact_id (FK), opportunity_id (FK), created_by, created_at
  - `crm_opportunities`: id, location_id, title, stage (enum), value, probability, expected_close_date, partner_id (FK), contact_id (FK), notes, created_by, created_at, updated_at
  - `crm_tasks`: id, location_id, title, description, status (enum), priority (enum), due_date, partner_id (FK), contact_id (FK), opportunity_id (FK), assigned_to (FK â†’ user_profiles), created_by, created_at
  - `crm_notes`: id, location_id, content, partner_id (FK), contact_id (FK), opportunity_id (FK), created_by, created_at
  - `crm_documents`: id, location_id, file_name, file_path, mime_type, partner_id (FK), contact_id (FK), opportunity_id (FK), uploaded_by, created_at
- `[x]` Create `supabase/migrations/004_analytics_tables.sql`
  - `patients`: id, location_id, patient_code (unique per location), first_name, last_name, date_of_birth, gender, source_partner_id (FK â†’ partners), created_at
  - `appointments`: id, location_id, patient_id (FK), therapist_id (FK), service_id (FK), scheduled_at, status (enum: completed/cancelled/no_show), revenue, import_log_id (FK), created_at
  - `services`: id, location_id, service_code, name, category, default_price, created_at
  - `therapists`: id, location_id, therapist_code, full_name, specialization, status, created_at
  - `invoices`: id, location_id, patient_id (FK), appointment_id (FK), invoice_number, amount, issued_at, import_log_id (FK)
  - `payments`: id, location_id, invoice_id (FK), amount_paid, payment_method, paid_at, import_log_id (FK)
- `[x]` Create `supabase/migrations/013_monthly_targets.sql`
  - `monthly_targets`: location_id, target_month, target_revenue, target_sessions
- `[x]` Create `supabase/migrations/005_staging_tables.sql`
  - `staging_patients`, `staging_appointments`, `staging_invoices`, `staging_payments`, `staging_services`, `staging_therapists`
  - Each mirrors production table + adds: `import_log_id`, `validation_errors` (jsonb), `is_valid` (bool)
- `[x]` Create `supabase/migrations/006_mapping_tables.sql`
  - `partner_mapping`: id, location_id, erp_partner_name, partner_id (FK)
  - `contact_mapping`: id, location_id, erp_contact_ref, contact_id (FK)
  - `service_mapping`: id, location_id, erp_service_code, service_id (FK)
  - `therapist_mapping`: id, location_id, erp_therapist_code, therapist_id (FK)
- `[x]` Create `supabase/migrations/007_rls_policies.sql`
  - Enable RLS on all tables
  - Location-scoped policies: `location_id = auth.jwt()->'location_id'`
  - super_admin bypass: `auth.jwt()->'role' = 'super_admin'`
- `[x]` Create `supabase/migrations/008_indexes.sql`
  - Index all FK columns
  - Index filter columns: `status`, `scheduled_at`, `created_at`, `partner_id`, `contact_id`, `therapist_id`
- `[x]` Create `supabase/migrations/009_materialized_views.sql`
  - `mv_daily_summary`: date, location_id, revenue, visits, new_patients, returning_patients, completed, cancelled, no_show
  - `mv_therapist_summary`: therapist_id, location_id, period_month, completed_sessions, revenue, unique_patients
  - `mv_partner_referrals`: partner_id, location_id, month, referral_revenue, referral_patients
- `[x]` Create `supabase/migrations/010_audit_triggers.sql`
  - Trigger function `log_audit_event()` â€” captures old/new row data as jsonb
  - Apply trigger to: partners, contacts, crm_activities, crm_opportunities, crm_tasks, crm_notes
- `[x]` Create `supabase/migrations/011_refresh_triggers.sql`
  - PostgreSQL function `refresh_analytics_views()` â€” calls `REFRESH MATERIALIZED VIEW CONCURRENTLY` for all 3 views
  - Called at end of `commit_import` function
- `[x]` Create `supabase/seed.sql`
  - 1 location, 1 super_admin user, sample partners/contacts, sample therapists/services

#### Acceptance Criteria
- All migrations apply cleanly via `supabase db push` with zero errors
- All FKs resolve without circular dependencies
- RLS blocks cross-location access in Supabase SQL editor test
- Seed data loads successfully

---

### WP-02 Â· Supabase Setup
**Status:** âœ… Completed
**Depends on:** WP-01 (migrations must exist first)
**Blocks:** WP-03, WP-09

#### Scope
Initialize Supabase project locally and in cloud. Create client wrappers. Configure Storage.

#### Tasks
- `[x]` Install Supabase CLI and initialize project (`supabase init`)
- `[x]` Create `.env.local` with: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `[x]` Create `.env.example` (placeholder values, committed to git)
- `[x]` Create `lib/supabase/client.ts` â€” browser-side Supabase client (anon key)
- `[x]` Create `lib/supabase/server.ts` â€” server-side client (service role, for API routes only)
- `[x]` Create `lib/supabase/middleware.ts` â€” session cookie refresh on every request
- `[x]` Create Storage buckets: `crm-documents` (private), `erp-imports` (private)
- `[x]` Apply all migrations via `supabase db push`
- `[x]` Generate TypeScript types: `supabase gen types typescript --local > types/supabase.ts`

#### Acceptance Criteria
- `supabase db push` succeeds
- Browser client connects and returns data from `locations` table
- Server client bypasses RLS and can read any row
- Types file generated with all 30+ tables represented

---

### WP-03 Â· Authentication & User Roles
**Status:** âœ… Completed
**Depends on:** WP-02
**Blocks:** All other WPs (auth guard must exist before writing protected routes)

#### Scope
Email/password auth via Supabase Auth. JWT role claims. Protected routes via Next.js middleware.

#### Files to create
- `lib/supabase/auth.ts`
- `lib/supabase/permissions.ts`
- `middleware.ts`
- `app/api/auth/login/route.ts`
- `app/api/auth/logout/route.ts`
- `app/api/auth/me/route.ts`
- `types/auth.ts`
- `constants/roles.ts`

#### Tasks
- `[x]` Define role enum in `constants/roles.ts`: `super_admin | admin | manager | staff`
- `[x]` Define `AuthUser` type in `types/auth.ts`: `{ id, email, role, location_id, full_name }`
- `[x]` Write `lib/supabase/auth.ts`:
  - `signIn(email, password)` â†’ returns session
  - `signOut()` â†’ clears session
  - `getSession()` â†’ returns current session or null
  - `getCurrentUser()` â†’ returns `AuthUser` from JWT claims
- `[x]` Write `lib/supabase/permissions.ts`:
  - `requireAuth(req)` â†’ throws `401` if no session
  - `requireRole(req, roles[])` â†’ throws `403` if role not in list
  - `requireLocation(req, location_id)` â†’ throws `403` if location mismatch
- `[x]` Write `middleware.ts`:
  - Intercept all `/api/*` routes
  - Refresh session cookie
  - Redirect unauthenticated requests to `401`
- `[x]` Write `POST /api/auth/login/route.ts`
- `[x]` Write `POST /api/auth/logout/route.ts`
- `[x]` Write `GET /api/auth/me/route.ts` â†’ returns `AuthUser`
- `[x]` Set up Supabase Auth hook to auto-create `user_profiles` row on new user signup
- `[x]` Set up custom JWT hook to embed `role` and `location_id` from `user_profiles`

#### Acceptance Criteria
- `POST /api/auth/login` with valid creds returns session cookie
- `GET /api/crm/partners` without session returns `401`
- `GET /api/auth/me` with valid session returns `{ id, email, role, location_id }`
- JWT claims include `role` and `location_id`

---

## Phase 2 â€” CRM Backend

CRM is now organized as five sales-manager modules. `partner_id` remains the shared link between partner profiles, contacts, meetings, to-dos, opportunities, patients, and referral performance.

---

### CRM-01 - CRM Overview
**Status:** Completed

#### Scope
Create a clean manager action page that summarizes what needs attention across Partners Hub, Pipeline, Calendar, and Referral Performance.

#### Dashboard sections
- Today's CRM Actions: overdue tasks, today's meetings, and upcoming follow-ups.
- Partners To Revisit: active partners due by `last_touch_date + contact_interval`, with 30 days as the default interval.
- Pipeline Snapshot: stage counts, stage values, active referrers, and top open opportunities.
- Referral Performance Snapshot: referred patients, sessions, revenue, commission owed, and top partners this month.

#### Primary files
- `app/(dashboard)/crm/overview/page.tsx`
- `components/crm-workspace.tsx`
- `app/api/crm/overview/route.ts`
- `lib/crm/overview.ts`

#### Acceptance Criteria
- `/api/crm/overview` has no reminder period query key.
- Partners to revisit are based on active partner last visit date and contact interval.
- The page stays short and action-focused.
- Detailed tables remain in Partners Hub, Pipeline, Calendar, and Referral Performance.

---
### CRM-02 · Partners Hub
**Status:** âœ… Completed

#### Scope
Manage referral partners and nested partner contacts. The hub also exposes partner-level CRM counts, referral totals, and commission settings.

#### Primary files
- `app/(dashboard)/crm/partners-hub/page.tsx`
- `components/crm-workspace.tsx`
- `lib/crm/partners.ts`
- `lib/crm/contacts.ts`
- `lib/validations/partners.ts`
- `lib/validations/contacts.ts`
- `app/api/crm/partners/*`
- `app/api/crm/contacts/*`

#### Acceptance Criteria
- Partners and contacts are managed from one visible module.
- Partner detail can return contacts, counts, referral summary, and commission owed.
- Legacy route redirects are configured in `next.config.mjs`.

---

### CRM-03 · Pipeline
**Status:** âœ… Completed

#### Scope
Track referral opportunities using clinic-specific stages: `prospect`, `first_contact`, `discussion`, `agreement_pending`, `active_referrer`, and `inactive`.

#### Primary files
- `app/(dashboard)/crm/pipeline/page.tsx`
- `components/crm-workspace.tsx`
- `constants/crm-stages.ts`
- `lib/crm/pipeline.ts`
- `lib/validations/pipeline.ts`
- `app/api/crm/pipeline/*`

#### Acceptance Criteria
- Pipeline stages use the new referral-focused enum values.
- Legacy pipeline endpoints remain as compatibility aliases.

---

### CRM-04 · Calendar
**Status:** âœ… Completed

#### Scope
Manage meetings, follow-ups, and tasks together so a sales manager can see relationship work in one calendar-focused place.

#### Primary files
- `app/(dashboard)/crm/calendar/page.tsx`
- `components/crm-workspace.tsx`
- `lib/crm/calendar.ts`
- `lib/crm/tasks.ts`
- `lib/crm/validate-links.ts`
- `lib/validations/calendar.ts`
- `lib/validations/tasks.ts`
- `app/api/crm/calendar/*`
- `app/api/crm/tasks/*`

#### Acceptance Criteria
- Calendar activities and to-dos are shown under one visible module.
- Shared link validation checks partners, contacts, opportunities, and assignees in parallel.
- Legacy route redirects are configured in `next.config.mjs`.

---

### CRM-05 · Referral Performance
**Status:** âœ… Completed

#### Scope
Track referred patients, completed referral sessions, referral revenue, commission rates, and commission owed by partner.

#### Primary files
- `app/(dashboard)/crm/referral-performance/page.tsx`
- `components/crm-workspace.tsx`
- `lib/crm/reports.ts`
- `app/api/crm/referral-performance/route.ts`
- `supabase/migrations/026_crm_streamline.sql`

#### Acceptance Criteria
- `GET /api/crm/referral-performance` returns partner rows, totals, monthly breakdown, and commission owed.
- Legacy report endpoints remain as internal compatibility aliases.

---

## Phase 3 â€” Import Pipeline

---

### WP-09 Â· Import: Upload & Preview
**Status:** âœ… Completed
**Depends on:** WP-02, WP-03
**Blocks:** WP-10

#### Scope
Initialize file uploads and temporary ingestion. Write core parsers and route handlers.

#### Files to create
- `lib/import/parser.ts`
- `lib/import/detector.ts`
- `lib/import/upload.ts`
- `app/api/import/upload/route.ts`
- `app/api/import/preview/route.ts`

#### Tasks
- `[x]` Install deps: `papaparse` (CSV), `xlsx` (Excel), `@types/papaparse`
- `[x]` Write `lib/import/detector.ts`:
  - Filename â†’ table type mapping (patients/appointments/invoices/payments/services/therapists)
  - Returns `ImportType` enum value or `unknown`
- `[x]` Write `lib/import/parser.ts`:
  - `parseCSV(buffer, filename)` â†’ `{ columns, rows }`
  - `parseXLSX(buffer, filename)` â†’ `{ columns, rows }`
  - Auto-detect format by file extension
- `[x]` Write `lib/import/upload.ts`:
  - Parse file
  - Detect type
  - Upload raw file to Supabase Storage `erp-imports` bucket
  - Insert staging rows into appropriate `staging_*` table
  - Create `import_logs` row with `status = 'pending'`
  - Return `{ import_log_id, detected_type, columns, preview_rows (first 10) }`
- `[x]` Write `POST /api/import/upload` â€” multipart handler
- `[x]` Write `GET /api/import/preview?import_log_id=UUID` â€” returns staging rows + columns

#### Acceptance Criteria
- Upload `patients.csv` â†’ `detected_type = 'patients'`, staging rows created
- Upload `appointments.xlsx` â†’ parsed correctly, staging rows created
- Unrecognized filename â†’ `400` with clear error message
- Preview returns first 10 rows with correct column names

---

### WP-10 Â· Import: Validate & Commit
**Status:** âœ… Completed
**Depends on:** WP-09, WP-14 (mapping must exist for commit)

#### Files to create
- `lib/import/validate.ts`
- `lib/import/commit.ts`
- `lib/validations/import.ts`
- `supabase/functions/commit_import.sql`
- `app/api/import/validate/route.ts`
- `app/api/import/commit/route.ts`
- `app/api/import/logs/route.ts`

#### Tasks
- `[x]` Write Zod schemas in `lib/validations/import.ts` for each staging type:
  - `StagingPatientSchema`, `StagingAppointmentSchema`, `StagingInvoiceSchema`, etc.
  - Include required fields, date format, numeric ranges, enum values
- `[x]` Write `lib/import/validate.ts`:
  - Load all staging rows for `import_log_id`
  - Run Zod schema per row
  - Write `validation_errors` jsonb + set `is_valid` flag per row
  - Update `import_logs`: `{ status: 'validated'|'failed', error_summary: { valid, invalid, errors[] } }`
- `[x]` Write `supabase/functions/commit_import.sql` PostgreSQL function:
  - Accept `import_log_id` param
  - Check `import_logs.status = 'validated'`
  - Apply mapping table lookups to resolve FKs
  - UPSERT from staging to production (natural key: `patient_code`, `invoice_number`, etc.)
  - Delete staging rows
  - Update `import_logs.status = 'committed'`
  - Call `refresh_analytics_views()`
  - Full rollback on any error
- `[x]` Write `lib/import/commit.ts` â€” calls the PostgreSQL function via RPC
- `[x]` Write route handlers: validate, commit, logs (paginated list)

#### Acceptance Criteria
- Valid CSV validates cleanly, `import_logs.status = 'validated'`
- Row with missing required field gets `validation_errors` populated, `is_valid = false`
- Commit moves valid rows to production, staging rows deleted, views refreshed
- Commit with any invalid rows returns `400` (blocked)
- Duplicate rows upserted (not duplicated) based on natural key

---

### WP-14 Â· Import: Mapping
**Status:** âœ… Completed
**Depends on:** WP-09
**Blocks:** WP-10 (commit needs mappings resolved)

#### Files to create
- `lib/import/mapping.ts`
- `lib/validations/mapping.ts`
- `app/api/import/mapping/route.ts`

#### Tasks
- `[x]` Write Zod schema: `CreateMappingSchema` (type, erp_value, internal_id)
- `[x]` Write `lib/import/mapping.ts`:
  - `getMappings(locationId, type)` â€” list all mappings of given type
  - `getUnresolvedMappings(locationId, importLogId)` â€” ERP values with no matching mapping
  - `createMapping(locationId, data)` â€” creates/updates a mapping entry
  - `applyMappings(locationId, importLogId)` â€” re-evaluates all staging rows after new mappings added
- `[x]` Write `GET /api/import/mapping?type=therapist|service|partner|contact`
- `[x]` Write `POST /api/import/mapping`
- `[x]` Write `GET /api/import/mapping/unresolved?import_log_id=UUID`

#### Acceptance Criteria
- ERP therapist code `"TH001"` maps to internal therapist UUID
- `getUnresolvedMappings` returns only ERP values with no match
- After creating mapping, `applyMappings` re-validates affected staging rows

---

## Phase 4 â€” Analytics Backend

---

### WP-11 Â· Analytics Data Storage
**Status:** âœ… Completed
**Depends on:** WP-10 (production data must exist to test views)

#### Tasks
- `[x]` Review `docs/analytics_rules.md` before creating analytics views
- `[x]` Confirm `monthly_targets` contains monthly revenue/session targets for analytics calculations
- `[x]` Verify materialized views created correctly in WP-01 migrations
- `[x]` Run `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_daily_summary` manually, confirm data
- `[x]` Run `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_therapist_summary` manually, confirm data
- `[x]` Run `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_partner_referrals` manually, confirm data
- `[x]` Verify `refresh_analytics_views()` is called after commit in `commit_import.sql`
- `[x]` Confirm unique indexes exist for direct manual `CONCURRENTLY` refreshes; transactional commit refreshes use non-concurrent refresh

#### Acceptance Criteria
- All 3 materialized views return data after seed + commit
- Refresh function runs without error after a commit

---

### WP-12 Â· Analytics Calculation Functions
**Status:** âœ… Completed
**Depends on:** WP-11

#### Files to create
- `lib/analytics/helpers.ts`
- `lib/analytics/performance-overview.ts`
- `lib/analytics/daily-performance.ts`
- `lib/analytics/therapist-performance.ts`
- `types/analytics.ts`

#### Tasks
- `[x]` Review the WP-12 section in `docs/analytics_rules.md` before implementing calculations
- `[x]` Write `lib/analytics/helpers.ts`:
  - `getMTDRange(date)` â†’ `{ from: start_of_month, to: date }`
  - `getYTDRange(date)` â†’ `{ from: start_of_year, to: date }`
  - `countWorkingDays(appointments, therapistId, from, to)` â†’ distinct days with sessions
- `[x]` Define output types in `types/analytics.ts`: `PerformanceOverview`, `DailyPerformanceRow`, `TherapistPerformanceRow`
- `[x]` Write `lib/analytics/performance-overview.ts`:
  - Query invoice/session analytics for YTD actual revenue and actual session count
  - Query targets/last FY comparison data for YTD target revenue, YTD target sessions, and last FY benchmark metrics
  - Compute YTD target achieved for revenue and sessions
  - Compute YTD averages: price per session, sessions per client, spending per client, purchases per client
  - Return monthly performance for gross revenue and sessions
  - Return distribution datasets: last FY package distribution, YTD package distribution, YTD customer profile, YTD referral sources
- `[x]` Write `lib/analytics/daily-performance.ts`:
  - Query invoice/session analytics for the selected month-to-date range
  - Return MTD sales summary: actual sales, MTD target sales, full month target sales, percent target sales achieved
  - Return MTD performance by daily sales
  - Return MTD session summary: actual sessions, MTD target sessions, full month target sessions, percent target sessions achieved
  - Return MTD performance by daily sessions
- `[x]` Write `lib/analytics/therapist-performance.ts`:
  - Query `mv_therapist_summary` for date range
  - Compute per therapist: `utilization_rate = completed / (working_days Ã— 8) Ã— 100`
  - Compute: `rebooking_rate = patients_with_>1_session / total_unique_patients Ã— 100`

#### Acceptance Criteria
- Performance overview returns the agreed YTD revenue, session, average, benchmark, monthly, package, customer profile, and referral source datasets
- Daily performance returns the agreed MTD sales/session summary and daily trend datasets
- YTD values match manual SQL query on seed data
- Utilization rate for 40 completed sessions over 10 days = `40 / (10 Ã— 8) Ã— 100 = 50%`
- Rebooking rate computes correctly from seed data

---

### WP-13 Â· Analytics APIs
**Status:** âœ… Completed
**Depends on:** WP-12

#### Files to create
- `lib/validations/analytics.ts`
- `app/api/analytics/performance-overview/route.ts`
- `app/api/analytics/daily-performance/route.ts`
- `app/api/analytics/therapist-performance/route.ts`

#### Tasks
- `[x]` Review the WP-13 section in `docs/analytics_rules.md` before implementing API contracts
- `[x]` Write `lib/validations/analytics.ts`:
  - `PerformanceQuerySchema`: `{ from?, to?, location_id? }`
  - `DailyPerformanceQuerySchema`: `{ from, to, location_id? }`
  - `TherapistQuerySchema`: `{ from, to, location_id?, therapist_id? }`
- `[x]` Write `GET /api/analytics/performance-overview/route.ts`
  - Parse + validate query params
  - Call `getPerformanceOverview(locationId, dateRange)`
  - Return full `PerformanceOverview` object with revenue/session YTD actuals, YTD targets, achieved rates, YTD averages, last FY benchmark averages, monthly revenue/sessions, package distribution, customer profile, and referral source datasets
- `[x]` Write `GET /api/analytics/daily-performance/route.ts`
  - Parse + validate query params
  - Call `getDailyPerformance(locationId, dateRange)`
  - Return `DailyPerformance` object with MTD actual/target/month target sales, sales target achieved, daily sales trend, MTD actual/target/month target sessions, sessions target achieved, and daily sessions trend
- `[x]` Write `GET /api/analytics/therapist-performance/route.ts`
  - Parse + validate query params
  - Call `getTherapistPerformance(locationId, dateRange, therapistId?)`
  - Return `TherapistPerformanceRow[]`

#### Acceptance Criteria
- All 3 endpoints return correct data shape
- `?location_id` filter works correctly (super_admin can query any)
- Invalid date params return Zod validation error with `400`

---

## Phase 5 â€” Cross-Cutting

---

### WP-16 Â· Audit Logs & Permissions
**Status:** âœ… Completed
**Depends on:** WP-03 (auth must work), WP-01 (triggers must be set up)

#### Files to create
- `lib/db/audit.ts`
- `app/api/audit-logs/route.ts`

#### Tasks
- `[x]` Verify audit triggers fire correctly (test via Supabase SQL editor: update a partner, check `audit_logs`)
- `[x]` Write `lib/db/audit.ts`:
  - `listAuditLogs(locationId, filters)` â€” paginated, filter by table_name/user_id/date
  - `getAuditLog(id)` â€” single log with full diff
- `[x]` Write `GET /api/audit-logs` â€” admin-only (`requireRole(['admin', 'super_admin'])`)
- `[x]` Review all RLS policies from `007_rls_policies.sql` â€” confirm all tables covered
- `[x]` Test: `staff` user cannot read another location's data
- `[x]` Test: `super_admin` can read all locations

#### Acceptance Criteria
- `UPDATE partners SET name=... WHERE id=...` â†’ row appears in `audit_logs` with old/new data
- `GET /api/audit-logs` with `staff` role â†’ `403`
- `GET /api/audit-logs` with `admin` role â†’ paginated results

---

### WP-17 Â· Optimization
**Status:** âœ… Completed
**Depends on:** All previous WPs complete

#### Files to create
- `lib/api/response.ts`
- `lib/api/errors.ts`
- `lib/api/cache.ts`

#### Tasks
- `[x]` Write standardized response helpers in `lib/api/response.ts`:
  - `ok(data, meta?)` â†’ `{ data, meta }`
  - `err(message, code, details?)` â†’ `{ error, code, details }`
  - `paginated(data, total, page, limit)` â†’ `{ data, meta: { total, page, limit, pages } }`
- `[x]` Write typed error classes in `lib/api/errors.ts`:
  - `AppError`, `NotFoundError`, `UnauthorizedError`, `ForbiddenError`, `ValidationError`
- `[x]` Write cache wrapper in `lib/api/cache.ts`:
  - Wrap `unstable_cache` from Next.js
  - Default TTL: 5 minutes for analytics routes
  - Cache key: `[route, location_id, from, to]`
- `[x]` Apply cache wrapper to all 3 analytics routes
- `[x]` Review all CRM list endpoints for N+1 queries â€” replace with JOINs where found
- `[x]` Run `EXPLAIN ANALYZE` on slowest queries, add missing indexes to migration `008_indexes.sql`
- `[x]` Backfill standardized response shape to all existing route handlers

#### Acceptance Criteria
- All API responses use consistent `{ data }` or `{ error, code }` shape
- Analytics routes return cached response on second identical request (< 1ms)
- No N+1 queries in CRM list endpoints (verified via query logging)

---

## Phase 6 - Frontend Access

---

### WP-18 - Login Page & Access Gate
**Status:** âœ… Completed
**Depends on:** WP-03, App Router frontend v1

#### Scope
Give v1 a dedicated sign-in entry point and prevent unauthenticated visitors from seeing dashboard pages.

#### Files to create
- `app/login/page.tsx`
- `components/login-page.tsx`
- `workflow/WP-18-login-access-gate/README.md`

#### Tasks
- `[x]` Add `/login` as the frontend sign-in page
- `[x]` Move the sidebar login form out of the dashboard shell
- `[x]` Preserve only safe same-app return paths after login
- `[x]` Redirect unauthenticated App Router page requests to `/login`
- `[x]` Redirect authenticated visitors from `/login` to the workspace
- `[x]` Keep API auth responses as API errors for frontend consumers

#### Acceptance Criteria
- Visiting analytics or CRM pages without a session lands on `/login`
- Login returns the user to the requested in-app page
- Authenticated users do not remain on `/login`
- Protected API routes continue returning auth errors instead of login HTML

---

## Phase 7 - Employee Operations

---

### WP-19 - Documents
**Status:** âœ… Completed
**Depends on:** WP-03, Supabase Storage

#### Scope
Provide a searchable employee document library for SOP, Guidance, Training, Manual, and Other files.

#### Files to create
- `supabase/migrations/017_employee_documents_and_clinics.sql`
- `supabase/migrations/018_wp19_wp20_permission_defaults.sql`
- `lib/documents/documents.ts`
- `lib/validations/documents.ts`
- `app/api/documents/route.ts`
- `app/api/documents/[id]/route.ts`
- `app/api/documents/[id]/versions/route.ts`
- `components/documents-workspace.tsx`
- `app/(dashboard)/documents/library/page.tsx`
- `workflow/WP-19-documents/README.md`

#### Tasks
- `[x]` Create document categories, version tables, RLS, storage bucket, and document permissions
- `[x]` Add document search, upload, archive, signed-open, and version upload APIs
- `[x]` Add the employee library page and navigation entry
- `[x]` Support SOP, Guidance, Training, Manual, and Other categories
- `[x]` Apply the new migrations to Supabase

#### Acceptance Criteria
- Employees with read permission can search and open published documents
- Admins with write permission can upload and archive employee documents
- Document files stay in private Supabase Storage and open through short-lived signed links

---

### WP-20 - Clinics
**Status:** âœ… Completed
**Depends on:** WP-11 analytics appointment storage

#### Scope
Compare booking pressure across visible clinic locations and inspect therapist utilization at the selected location.

#### Files to create
- `lib/clinics/bookings.ts`
- `lib/clinics/utilization.ts`
- `lib/validations/clinics.ts`
- `app/api/clinics/locations/route.ts`
- `app/api/clinics/bookings/route.ts`
- `app/api/clinics/utilization/route.ts`
- `components/clinics-workspace.tsx`
- `app/(dashboard)/clinics/overview/page.tsx`
- `workflow/WP-20-clinics/README.md`

#### Tasks
- `[x]` Add clinic capacity setting support with an 8 slots/day fallback
- `[x]` Add visible-location booking pressure summary API
- `[x]` Add selected-clinic day, week, and month booking trend API
- `[x]` Add therapist utilization API for the selected clinic and date range
- `[x]` Add the clinic booking oversight page and navigation entry
- `[x]` Apply the new migrations to Supabase

#### Acceptance Criteria
- A permitted user can compare visible clinic booking pressure for a date range
- The selected clinic shows booking counts and therapist workload for the same range
- High-pressure clinics surface lower-pressure visible centers with open slots

---

## Notes & Decisions Log

| Date | Decision |
|---|---|
| 2026-05-20 | Migrating from Vite to Next.js 14 App Router |
| 2026-05-20 | Multi-location architecture with `location_id` on all tables |
| 2026-05-20 | ERP CSV headers consistent per filename â€” no dynamic column mapping needed |
| 2026-05-20 | Therapist utilization = completed_sessions / (working_days Ã— 8) Ã— 100 |
| 2026-05-20 | Color palette from existing Vite app preserved verbatim in Next.js Tailwind config |
