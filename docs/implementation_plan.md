# Prime Motion â€” Backend Architecture Implementation Plan (Final)

## Decisions Locked In

| Question | Decision |
|---|---|
| Framework | **Migrate to Next.js 14 (App Router)** â€” unified frontend + backend in one repo |
| Multi-tenancy | **Multi-location ready** â€” `locations` table + `location_id` FK on all data tables, RLS scoped by location |
| ERP CSV format | **Consistent headers per filename** â€” file type detected from filename, column mapping is fixed per type |
| Therapist utilization | **8 slots/day** â€” utilization = `completed_sessions / (working_days Ã— 8)` over selected period |
| Analytics session definitions | **Performance/Daily use sessions sold from invoice items; Therapist uses sessions delivered from appointments** â€” see `docs/analytics_rules.md` |
| Color palette | **Preserved** â€” all existing Tailwind tokens migrated 1:1 to `tailwind.config.js` in Next.js |

---

## Architecture Overview

```
Next.js 14 (App Router)
â”œâ”€â”€ Frontend (React/TSX) â€” migrated from current Vite/JSX
â””â”€â”€ Backend (API Routes) â€” /app/api/**

Supabase
â”œâ”€â”€ PostgreSQL â€” all data storage
â”œâ”€â”€ Auth â€” JWT-based, role claims in metadata
â”œâ”€â”€ Storage â€” crm-documents, employee-documents, erp-imports buckets
â””â”€â”€ Edge Functions â€” materialized view refresh after commit

Shared
â”œâ”€â”€ TypeScript types (types/)
â”œâ”€â”€ Zod validation schemas (lib/validations/)
â””â”€â”€ Service functions (lib/crm, lib/import, lib/analytics, lib/documents, lib/clinics)
```

---

### Planned Product Functions

The workspace has four top-level product functions: Analytics, Clinics, Documents, and CRM.

| Function | Purpose | Primary data source |
|---|---|---|
| Documents | Store and publish SOPs, manuals, training materials, and other internal references for employees and new-hire training | Document metadata in PostgreSQL, file assets in Supabase Storage |
| Clinics | Show bookings and utilization for a selected clinic by day, week, month, and therapist at that center | `locations`, `appointments`, `therapists`, and clinic capacity settings |
| CRM | Track referral partners, contacts, activities, tasks, pipeline stages, and partner referral performance | `partners`, `contacts`, `crm_activities`, `crm_tasks`, `crm_opportunities`, `patients.source_partner_id`, `mv_partner_referrals` |

`locations` remains the clinic/center boundary for v1. The Clinics function should reuse appointment and therapist data already imported for analytics instead of creating a separate booking source of truth.

---

## Color Palette (Preserved from Vite app)

These tokens are migrated verbatim into `tailwind.config.js`:

| Token | Value | Usage |
|---|---|---|
| `brand-primary` | `#003399` | Primary actions, active nav |
| `brand-blackberry` | `#2C2A4A` | Sidebar bg, dark text |
| `brand-lavender` | `#DABFFF` | Sidebar text, accents |
| `brand-purple` | `#907AD6` | Borders, secondary accents |
| `brand-pool` | `#7FDEFF` | Active indicators, highlights |
| `brand-surface` | `#F8F7FC` | Page background |
| `brand-border` | `#E8E3F2` | Card borders |
| `clinic-red` | `#B42318` | Cancelled/error states |
| `clinic-green` | `#027A48` | Completed/success states |
| `clinic-amber` | `#B54708` | Warning/no-show states |

---

## Database Schema Summary

### Multi-Location Design

Every data row carries a `location_id`. RLS policies enforce:
- Users only see rows matching their `location_id` (from JWT claim)
- Admins with `role = 'super_admin'` bypass location filter
- Analytics and Clinics APIs accept `?location_id=` param and filter accordingly

New table: `locations`
```
id, name, address, timezone, status, created_at
```

New column on all tables: `location_id UUID REFERENCES locations(id)`

### Table Inventory

**System:** `locations` Â· `user_profiles` Â· `import_logs` Â· `audit_logs`

**CRM:** `partners` Â· `contacts` Â· `crm_activities` Â· `crm_opportunities` Â· `crm_tasks` Â· `crm_notes` Â· `crm_documents`

Current CRM streamlining adds `partners.commission_rate`, clinic-specific opportunity stages (`prospect`, `first_contact`, `discussion`, `agreement_pending`, `active_referrer`, `inactive`), shared CRM link validation, partner detail referral summaries, and `GET /api/crm/referral-performance`.

**Analytics:** `patients` Â· `appointments` Â· `services` Â· `therapists` Â· `invoices` Â· `payments` Â· `monthly_targets`

**Documents:** `employee_documents` Â· `employee_document_versions` Â· `employee_document_categories`

**Clinics:** `clinic_capacity_settings` for center and therapist capacity assumptions; clinic booking and utilization views derive from `locations`, `appointments`, and `therapists`

**Staging:** `staging_patients` Â· `staging_appointments` Â· `staging_invoices` Â· `staging_payments` Â· `staging_services` Â· `staging_therapists`

**Mapping:** `partner_mapping` Â· `contact_mapping` Â· `service_mapping` Â· `therapist_mapping`

### Utilization Rate Formula
```
utilization_rate = completed_sessions / (working_days_in_period Ã— 8) Ã— 100
```
Where `working_days_in_period` = count of days in selected range that have at least 1 appointment for that therapist (or configured working days).

---

## Work Packages

### Status Snapshot

Checked on 2026-05-22 against the current backend code, migrations, API routes, deployed Supabase schema, and the completed checklist in `docs/workflow.md`.

| Phase | WP | Title | Status |
|---|---|---|---|
| 1 | WP-01 | Database Schema | Completed |
| 1 | WP-02 | Supabase Project Setup | Completed |
| 1 | WP-03 | Authentication & User Roles | Completed |
| 2 | CRM-01 | CRM Overview | Completed |
| 2 | CRM-02 | Partners Hub | Completed |
| 2 | CRM-03 | Pipeline | Completed |
| 2 | CRM-04 | Calendar | Completed |
| 2 | CRM-05 | Referral Performance | Completed |
| 3 | WP-09 | ERP Import - Upload & Preview | Completed |
| 3 | WP-10 | ERP Import - Validation & Commit | Completed |
| 3 | WP-14 | Mapping Backend | Completed |
| 4 | WP-11 | Analytics Data Storage | Completed |
| 4 | WP-12 | Analytics Calculation Functions | Completed |
| 4 | WP-13 | Analytics APIs | Completed |
| 5 | WP-16 | Audit Logs & Permissions | Completed |
| 5 | WP-17 | Optimization | Completed |
| 6 | WP-18 | Login Page & Application Access Gate | Completed |
| 7 | WP-19 | Documents | Completed |
| 7 | WP-20 | Clinics | Completed |

### Phase 1 â€” Foundation

---

#### WP-01 Â· Database Schema
**Deliverables:** Full PostgreSQL migration files for all tables, RLS, indexes, materialized views

**Migration files:**
- `001_locations.sql` â€” locations table
- `002_system_tables.sql` â€” user_profiles, import_logs, audit_logs
- `003_crm_tables.sql` â€” all CRM tables with FKs
- `004_analytics_tables.sql` â€” patients, appointments, services, therapists, invoices, payments
- `005_staging_tables.sql` â€” staging_* tables
- `006_mapping_tables.sql` â€” *_mapping tables
- `007_rls_policies.sql` â€” RLS per table, location-scoped
- `008_indexes.sql` â€” FKs + filter columns
- `009_materialized_views.sql` â€” mv_daily_summary, mv_therapist_summary, mv_partner_referrals
- `010_audit_triggers.sql` â€” auto audit_logs insert on mutation
- `011_refresh_triggers.sql` â€” refresh materialized views after import commit
- `012_reset_procedure.sql` â€” database reset procedure for dev/staging
- `013_monthly_targets.sql` â€” monthly_targets table for analytics KPI tracking
- `014_phase4_analytics.sql` â€” extended analytics views, functions, and helper queries
- `015_backend_completion.sql` â€” backend finalization patches
- `016_user_function_permissions.sql` â€” function-level user permission grants
- `017_employee_documents_and_clinics.sql` â€” employee document tables, document bucket, clinic capacity settings, permissions
- `018_wp19_wp20_permission_defaults.sql` â€” default employee document and clinic oversight grants

#### [NEW] Files:
```
supabase/migrations/
â”œâ”€â”€ 001_locations.sql
â”œâ”€â”€ 002_system_tables.sql
â”œâ”€â”€ 003_crm_tables.sql
â”œâ”€â”€ 004_analytics_tables.sql
â”œâ”€â”€ 005_staging_tables.sql
â”œâ”€â”€ 006_mapping_tables.sql
â”œâ”€â”€ 007_rls_policies.sql
â”œâ”€â”€ 008_indexes.sql
â”œâ”€â”€ 009_materialized_views.sql
â”œâ”€â”€ 010_audit_triggers.sql
â”œâ”€â”€ 011_refresh_triggers.sql
â”œâ”€â”€ 012_reset_procedure.sql
â”œâ”€â”€ 013_monthly_targets.sql
â”œâ”€â”€ 014_phase4_analytics.sql
â”œâ”€â”€ 015_backend_completion.sql
â”œâ”€â”€ 016_user_function_permissions.sql
â”œâ”€â”€ 017_employee_documents_and_clinics.sql
â””â”€â”€ 018_wp19_wp20_permission_defaults.sql
supabase/seed.sql
```

---

#### WP-02 Â· Supabase Project Setup
**Deliverables:** Supabase client wrappers, env config, Storage buckets, CLI setup

#### [NEW] Files:
```
lib/supabase/
â”œâ”€â”€ client.ts          â€” browser client (anon key)
â”œâ”€â”€ server.ts          â€” server client (service role)
â””â”€â”€ middleware.ts      â€” session refresh helper

supabase/config.toml
.env.local             â€” gitignored
.env.example           â€” template for team
```

---

#### WP-03 Â· Authentication & User Roles
**Deliverables:** Supabase Auth integration, JWT role claims, protected routes, session management

**Roles:** `super_admin` Â· `admin` Â· `manager` Â· `staff`

**JWT custom claims (set via Supabase hook):**
```json
{ "role": "admin", "location_id": "uuid" }
```

**Endpoints:**
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

#### [NEW] Files:
```
lib/supabase/auth.ts
lib/supabase/permissions.ts     â€” requireRole(), requireLocation() helpers
middleware.ts                   â€” Next.js root, protects /api/* and /dashboard/*
app/api/auth/login/route.ts
app/api/auth/logout/route.ts
app/api/auth/me/route.ts
types/auth.ts
constants/roles.ts
```

---

### Phase 2 â€” CRM Backend

CRM is kept lean around five visible modules. Internal services still use the underlying database entities (`partners`, `contacts`, `crm_activities`, `crm_tasks`, `crm_opportunities`) so the module stays compatible with analytics, imports, patients, and referral reporting.

All CRM modules follow the pattern:
```
Zod schema â†’ lib/crm service â†’ app/api/crm route â†’ RLS at DB
```

#### CRM-01 - CRM Overview
**Visible route:** `/crm/overview`

**Purpose:** Give the sales manager a clean action page that summarizes what needs attention across the CRM modules.

**Primary dashboard behavior:**
- Show today's CRM work across tasks, meetings, and follow-ups.
- Show active partners due for revisit based on `last_touch_date + contact_interval`.
- Use 30 days as the default partner contact interval when no custom interval is set.
- Show a short pipeline and referral snapshot only; detailed work stays in the module pages.

**Recommended dashboard sections:**
1. **Today's CRM Actions**
   - Overdue tasks.
   - Today's meetings.
   - Upcoming follow-ups.
2. **Partners To Revisit**
   - Active partners with no recorded visit.
   - Active partners where `last_touch_date + contact_interval <= today`.
   - Last visit date, interval, next visit date, and days overdue.
3. **Pipeline Snapshot**
   - Stage counts and values.
   - Active referrers.
   - Top open opportunities.
4. **Referral Performance Snapshot**
   - Referred patients this month.
   - Referral sessions this month.
   - Referral revenue this month.
   - Commission owed this month.
   - Top 5 partners by referred patients or revenue.

**Backend endpoint:**
```txt
GET /api/crm/overview
```

**Response shape:**
```ts
{
  todayActions: {
    overdueTasks: unknown[];
    todayMeetings: unknown[];
    upcomingFollowUps: unknown[];
  };
  partnersToRevisit: Array<{
    partnerId: string;
    partnerName: string;
    lastTouchDate: string | null;
    contactIntervalDays: number;
    nextFollowUpDate: string;
    daysOverdue: number | null;
    reason: string;
  }>;
  pipelineSnapshot: {
    totalCount: number;
    openCount: number;
    activeReferrers: number;
    totalValue: number;
    stageSummary: unknown[];
    openOpportunities: unknown[];
  };
  referralSnapshot: {
    referredPatientsThisMonth: number;
    referralSessionsThisMonth: number;
    referralRevenueThisMonth: number;
    commissionOwedThisMonth: number;
    topPartners: unknown[];
  };
}
```
### CRM-02 Â· Partners Hub
**Visible route:** `/crm/partners-hub`

**Purpose:** Manage referral partners, nested partner contacts, partner counts, referral summary, and commission rate.

**Primary files:**
```
app/(dashboard)/crm/partners-hub/page.tsx
components/crm-workspace.tsx
lib/crm/partners.ts
lib/crm/contacts.ts
lib/validations/partners.ts
lib/validations/contacts.ts
app/api/crm/partners/*
app/api/crm/contacts/*
```

Legacy route redirects are configured in `next.config.mjs`.

---

#### CRM-03 Â· Pipeline
**Visible route:** `/crm/pipeline`

**Purpose:** Track referral opportunities with clinic-specific stages: `prospect`, `first_contact`, `discussion`, `agreement_pending`, `active_referrer`, and `inactive`.

**Primary files:**
```
app/(dashboard)/crm/pipeline/page.tsx
components/crm-workspace.tsx
constants/crm-stages.ts
lib/crm/pipeline.ts
lib/validations/pipeline.ts
app/api/crm/pipeline/*
```

Old compatibility route:
Legacy pipeline endpoints remain as compatibility aliases.

---

#### CRM-04 Â· Calendar
**Visible route:** `/crm/calendar`

**Purpose:** Manage partner meetings, follow-ups, and tasks together in a simple calendar-focused work area.

**Primary files:**
```
app/(dashboard)/crm/calendar/page.tsx
components/crm-workspace.tsx
lib/crm/calendar.ts
lib/crm/tasks.ts
lib/crm/validate-links.ts
lib/validations/calendar.ts
lib/validations/tasks.ts
app/api/crm/calendar/*
app/api/crm/tasks/*
```

Tasks stay inside Calendar as to-dos; they are not a separate visible CRM module.

---

#### CRM-05 Â· Referral Performance
**Visible route:** `/crm/referral-performance`

**Purpose:** Show referred patients, completed referral sessions, referral revenue, monthly breakdown, commission rate, and commission owed by partner.

**Primary files:**
```
app/(dashboard)/crm/referral-performance/page.tsx
components/crm-workspace.tsx
lib/crm/reports.ts
app/api/crm/referral-performance/route.ts
supabase/migrations/026_crm_streamline.sql
```

Old compatibility route:
Legacy report endpoints remain as internal compatibility aliases.

---

### Phase 3 â€” Import Pipeline

---

#### WP-09 Â· ERP Import â€” Upload & Preview
**Endpoints:**
- `POST /api/import/upload`
- `GET /api/import/preview?import_log_id=`

**File type detection (by filename convention):**
| Filename contains | Table target |
|---|---|
| `patients` | staging_patients |
| `appointments` | staging_appointments |
| `invoices` | staging_invoices |
| `payments` | staging_payments |
| `services` | staging_services |
| `therapists` | staging_therapists |

**Flow:**
1. Receive multipart file
2. Detect type from filename
3. Parse CSV/XLSX â†’ extract headers + first 10 rows for preview
4. Store raw file in Supabase Storage `erp-imports` bucket
5. Insert `import_logs` row with `status = 'pending'`
6. Write parsed rows to corresponding `staging_*` table
7. Return `{ import_log_id, detected_type, columns, preview_rows }`

#### [NEW] Files:
```
lib/import/upload.ts
lib/import/parser.ts       â€” CSV (papaparse) + XLSX (xlsx) parsing
lib/import/detector.ts     â€” filename â†’ table type mapping
app/api/import/upload/route.ts
app/api/import/preview/route.ts
```

---

#### WP-10 Â· ERP Import â€” Validation & Commit
**Endpoints:**
- `POST /api/import/validate`
- `POST /api/import/commit`
- `GET /api/import/logs`

**Validate flow:**
1. Load staging rows for `import_log_id`
2. Run Zod schema per row
3. Write `validation_errors` jsonb to staging row on fail
4. Update `import_logs.status` â†’ `validated` or `failed`
5. Return error summary: `{ valid_rows, invalid_rows, errors[] }`

**Commit flow (transactional PostgreSQL function):**
1. Check `import_logs.status === 'validated'`
2. Execute SQL function `commit_import(import_log_id)`:
   - Apply `*_mapping` table lookups to resolve FK references
   - Upsert rows into production tables (natural key dedup)
   - Delete staging rows
   - Update `import_logs.status = 'committed'`
   - Trigger materialized view refresh
3. Full rollback on any error

#### [NEW] Files:
```
lib/import/validate.ts
lib/import/commit.ts
lib/validations/import.ts           â€” Zod schemas per import type
supabase/functions/commit_import.sql
app/api/import/validate/route.ts
app/api/import/commit/route.ts
app/api/import/logs/route.ts
```

---

#### WP-14 Â· Mapping Backend
**Endpoint:** `GET/POST/PATCH /api/import/mapping`

**Purpose:** Before commit, ERP string values (therapist codes, service names, partner names) must be mapped to internal UUIDs. Users resolve unmatched values in the UI before committing.

**Flow:**
1. After validation, `getUnresolvedMappings(import_log_id)` returns rows with unmapped FKs
2. User creates mappings via UI
3. `applyMappings(import_log_id)` re-evaluates staging rows
4. Commit is blocked until 0 unresolved mappings remain

#### [NEW] Files:
```
lib/import/mapping.ts
lib/validations/mapping.ts
app/api/import/mapping/route.ts
```

---

### Phase 4 â€” Analytics Backend

---

#### WP-11 Â· Analytics Data Storage
**Deliverables:** Materialized views ready, refresh mechanism wired

Follow `docs/analytics_rules.md` for source-of-truth rules before creating analytics views.

**Materialized views:**
- `mv_daily_summary` â€” `date`, `location_id`, `revenue`, `visits`, `new_patients`, `returning_patients`, `cancelled`, `no_show`, `completed`
- `mv_therapist_summary` â€” `therapist_id`, `location_id`, `period_start`, `period_end`, `completed_sessions`, `revenue`, `unique_patients`
- `mv_partner_referrals` â€” `partner_id`, `location_id`, `month`, `referral_revenue`, `referral_patients`

**Target inputs:**
- `monthly_targets` â€” `location_id`, `target_month`, `target_revenue`, `target_sessions`

Refresh triggered by PostgreSQL function after `commit_import` succeeds.

#### [MODIFY] Files:
```
supabase/migrations/009_materialized_views.sql   â€” already planned in WP-01
supabase/migrations/011_refresh_triggers.sql     â€” already planned in WP-01
```

---

#### WP-12 Â· Analytics Calculation Functions
**Deliverables:** Pure TypeScript service functions, no raw SQL in routes

Follow the WP-12 section in `docs/analytics_rules.md` before implementing calculations.

**Utilization formula:**
```ts
// 8 slots per day, per therapist
const workingDays = countDistinctDays(appointments, therapistId, dateRange)
const utilizationRate = (completedSessions / (workingDays * 8)) * 100
```

**Rebooking rate:**
```ts
// Patients with >1 appointment in the period
const rebookedPatients = patients.filter(p => p.appointmentCount > 1).length
const rebookingRate = (rebookedPatients / totalUniquePatients) * 100
```

#### [NEW] Files:
```
lib/analytics/
â”œâ”€â”€ performance-overview.ts
â”œâ”€â”€ daily-performance.ts
â”œâ”€â”€ therapist-performance.ts
â””â”€â”€ helpers.ts                â€” date range utils, MTD/YTD, working day count
types/analytics.ts
```

---

#### WP-13 Â· Analytics APIs
**Endpoints:**

Follow the WP-13 section in `docs/analytics_rules.md` before implementing API contracts.

##### `GET /api/analytics/performance-overview`
Query params: `?from=YYYY-MM-DD&to=YYYY-MM-DD&location_id=UUID`
```ts
{
  actual_revenue: number,
  ytd_target_revenue: number,
  ytd_revenue_target_achieved: number,   // % 0-100
  actual_sessions: number,
  ytd_target_sessions: number,
  ytd_sessions_target_achieved: number,  // % 0-100
  ytd_avg_price_per_session: number,
  ytd_avg_sessions_per_client: number,
  ytd_avg_spending_per_client: number,
  ytd_avg_purchases_per_client: number,
  last_fy_avg_price_per_session: number,
  last_fy_avg_sessions_per_client: number,
  last_fy_avg_spending_per_client: number,
  last_fy_avg_purchases_per_client: number,
  monthly_gross_revenue: Array<{ month: string, actual: number, target?: number }>,
  monthly_sessions: Array<{ month: string, actual: number, target?: number }>,
  last_fy_package_distribution: Array<{ package: string, value: number }>,
  ytd_package_distribution: Array<{ package: string, value: number }>,
  ytd_customer_profile: Array<{ segment: string, value: number }>,
  ytd_referral_sources: Array<{ source: string, value: number }>
}
```

##### `GET /api/analytics/daily-performance`
Query params: `?from=YYYY-MM-DD&to=YYYY-MM-DD&location_id=UUID`
```ts
{
  mtd_actual_sales: number,
  mtd_target_sales: number,
  month_target_sales: number,
  sales_target_achieved: number,      // % 0-100
  daily_sales: Array<{ date: string, actual: number, target?: number }>,
  mtd_actual_sessions: number,
  mtd_target_sessions: number,
  month_target_sessions: number,
  sessions_target_achieved: number,   // % 0-100
  daily_sessions: Array<{ date: string, actual: number, target?: number }>
}
```

##### `GET /api/analytics/therapist-performance`
Query params: `?from=YYYY-MM-DD&to=YYYY-MM-DD&location_id=UUID&therapist_id=UUID`
```ts
Array<{
  therapist_id: string, therapist_name: string,
  completed_sessions: number, revenue: number,
  avg_revenue_per_session: number,
  utilization_rate: number,         // completed / (days Ã— 8) Ã— 100
  patient_rebooking_rate: number
}>
```

#### [NEW] Files:
```
lib/validations/analytics.ts
app/api/analytics/performance-overview/route.ts
app/api/analytics/daily-performance/route.ts
app/api/analytics/therapist-performance/route.ts
```

---

### Phase 5 â€” Cross-Cutting

---

#### WP-16 Â· Audit Logs, Permissions & Admin Management
**Deliverables:** Auto audit trail, admin log viewer, finalized RLS, admin user management

- Trigger on all CRM + analytics tables inserts/updates/deletes â†’ `audit_logs` row with `old_data`/`new_data` jsonb diff
- `GET /api/audit-logs` â€” admin-only, paginated, filterable
- `GET/POST /api/admin/users` â€” admin user CRUD
- `PATCH /api/admin/users/[id]/permissions` â€” per-user function permissions
- `GET /api/admin/permissions` â€” list all configurable permissions

#### [NEW] Files:
```
lib/db/audit.ts
lib/admin/users.ts
lib/validations/admin.ts
constants/function-permissions.ts
app/api/audit-logs/route.ts
app/api/admin/users/route.ts
app/api/admin/users/[id]/permissions/route.ts
app/api/admin/permissions/route.ts
docs/admin_permissions.md
```

---

#### WP-17 Â· Optimization
**Deliverables:** Caching, error standardization, performance indexes

- `unstable_cache` on analytics routes (5-min TTL, keyed by location_id + date range)
- Standardized API response shape: `{ data, error, meta }`
- All FK columns indexed (migration `008_indexes.sql`)
- N+1 review on CRM join endpoints

#### [NEW] Files:
```
lib/api/response.ts     â€” success/error response helpers
lib/api/errors.ts       â€” typed AppError classes
lib/api/cache.ts        â€” cache wrapper
```

---

### Phase 6 - Frontend Access

---

#### WP-18 - Login Page & Application Access Gate
**Deliverables:** Dedicated login page for the App Router frontend and a page-level auth gate for the v1 workspace.

- Move sign-in out of the dashboard sidebar and into `/login`
- Preserve the intended destination with a safe internal `next` path after login
- Redirect unauthenticated App Router page requests to `/login`
- Keep API auth behavior unchanged so protected API routes still return auth errors instead of HTML redirects
- Redirect authenticated users away from `/login` into the workspace

#### [NEW] Files:
```
app/login/page.tsx
components/login-page.tsx
workflow/WP-18-login-access-gate/README.md
```

#### [UPDATED] Files:
```
middleware.ts
lib/supabase/middleware.ts
components/dashboard-shell.tsx
```

---

### Phase 7 - Documents and Clinics

---

#### WP-19 - Documents
**Deliverables:** Permission-controlled internal document library for SOPs, manuals, training documents, and new-hire references.

**Current status:** Completed. Application code, routes, navigation, and migrations are in place, and migrations `017` and `018` were applied to the configured Supabase project on 2026-05-22.

**Storage design:**
- Store document metadata, categories, status, version history, author, and access scope in PostgreSQL
- Store uploaded file assets in Supabase Storage bucket `employee-documents`
- Keep published documents available to employees through read permissions while restricting upload, edit, archive, and publish actions

**Core behaviors:**
- List and search documents by title, category, audience, and file name
- Open the latest published version for employee use
- Upload a new document or a new version with audit history
- Support SOP, Guidance, Training, Manual, and Other document categories
- Allow training materials to be marked for onboarding/new employees

**Endpoints:**
- `GET/POST /api/documents`
- `GET/PATCH/DELETE /api/documents/[id]`
- `POST /api/documents/[id]/versions`

#### [NEW] Files:
```
lib/documents/documents.ts
lib/validations/documents.ts
app/api/documents/route.ts
app/api/documents/[id]/route.ts
app/api/documents/[id]/versions/route.ts
app/(dashboard)/documents/library/page.tsx
types/documents.ts
```

---

#### WP-20 - Clinics
**Deliverables:** Clinic operations view for bookings and utilization at the selected center by day, week, month, and therapist.

**Current status:** Completed. Application code, routes, navigation, and migrations are in place, and migrations `017` and `018` were applied to the configured Supabase project on 2026-05-22.

**Data rules:**
- Treat the selected clinic as a `location_id`
- Use appointments as the booking source of truth
- Reuse therapist assignments and clinic-scoped RLS from the analytics model
- Compute utilization against configured clinic or therapist capacity, defaulting to the existing 8 slots/day rule until capacity settings are configured

**Core behaviors:**
- Show booking counts for the selected clinic across day, week, and month ranges
- Show bookings plus completed, cancelled, and no-show appointment counts in the selected period
- Show utilization for the clinic overall and each therapist at that center
- Compare booking pressure across visible locations before drilling into therapist workload
- Keep date-range and clinic filters consistent with Analytics

**Endpoints:**
- `GET /api/clinics/locations?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `GET /api/clinics/bookings?location_id=UUID&from=YYYY-MM-DD&to=YYYY-MM-DD&granularity=day|week|month`
- `GET /api/clinics/utilization?location_id=UUID&from=YYYY-MM-DD&to=YYYY-MM-DD&therapist_id=UUID`

#### [NEW] Files:
```
lib/clinics/bookings.ts
lib/clinics/utilization.ts
lib/validations/clinics.ts
app/api/clinics/bookings/route.ts
app/api/clinics/locations/route.ts
app/api/clinics/utilization/route.ts
app/(dashboard)/clinics/overview/page.tsx
types/clinics.ts
```

---

## Final Folder Structure

```
prime-motion/
â”œâ”€â”€ app/
â”‚   â”œâ”€â”€ (dashboard)/                 â† migrated frontend pages
â”‚   â”‚   â”œâ”€â”€ layout.tsx               â† wraps pages in DashboardShell
â”‚   â”‚   â”œâ”€â”€ performance/
â”‚   â”‚   â”‚   â”œâ”€â”€ overview/page.tsx
â”‚   â”‚   â”‚   â”œâ”€â”€ daily/page.tsx
â”‚   â”‚   â”‚   â””â”€â”€ therapists/page.tsx
â”‚   â”‚   â”œâ”€â”€ operations/
â”‚   â”‚   â”‚   â”œâ”€â”€ scheduling/page.tsx
â”‚   â”‚   â”‚   â””â”€â”€ backlog/page.tsx
â”‚   â”‚   â””â”€â”€ crm/
â”‚   â”‚       â”œâ”€â”€ partners-hub/page.tsx
â”‚   â”‚       â”œâ”€â”€ pipeline/page.tsx
â”‚   â”‚       â”œâ”€â”€ calendar/page.tsx
â”‚   â”‚       â””â”€â”€ referral-performance/page.tsx
â”‚   â”œâ”€â”€ login/
â”‚   â”‚   â””â”€â”€ page.tsx
â”‚   â”œâ”€â”€ api/
â”‚   â”‚   â”œâ”€â”€ admin/
â”‚   â”‚   â”‚   â”œâ”€â”€ permissions/route.ts
â”‚   â”‚   â”‚   â””â”€â”€ users/
â”‚   â”‚   â”‚       â”œâ”€â”€ route.ts
â”‚   â”‚   â”‚       â””â”€â”€ [id]/permissions/route.ts
â”‚   â”‚   â”œâ”€â”€ auth/
â”‚   â”‚   â”‚   â”œâ”€â”€ login/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ logout/route.ts
â”‚   â”‚   â”‚   â””â”€â”€ me/route.ts
â”‚   â”‚   â”œâ”€â”€ crm/
â”‚   â”‚   â”‚   â”œâ”€â”€ partners/route.ts Â· [id]/route.ts Â· options/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ contacts/route.ts Â· [id]/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ pipeline/route.ts Â· [id]/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ calendar/route.ts Â· [id]/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ tasks/route.ts Â· [id]/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ referral-performance/route.ts
â”‚   â”‚   â”‚   â””â”€â”€ dashboard-summary/route.ts
â”‚   â”‚   â”œâ”€â”€ import/
â”‚   â”‚   â”‚   â”œâ”€â”€ upload/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ preview/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ validate/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ commit/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ logs/route.ts
â”‚   â”‚   â”‚   â””â”€â”€ mapping/
â”‚   â”‚   â”‚       â”œâ”€â”€ route.ts
â”‚   â”‚   â”‚       â””â”€â”€ unresolved/route.ts
â”‚   â”‚   â”œâ”€â”€ analytics/
â”‚   â”‚   â”‚   â”œâ”€â”€ performance-overview/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ daily-performance/route.ts
â”‚   â”‚   â”‚   â””â”€â”€ therapist-performance/route.ts
â”‚   â”‚   â”œâ”€â”€ clinics/
â”‚   â”‚   â”‚   â”œâ”€â”€ bookings/route.ts
â”‚   â”‚   â”‚   â”œâ”€â”€ locations/route.ts
â”‚   â”‚   â”‚   â””â”€â”€ utilization/route.ts
â”‚   â”‚   â”œâ”€â”€ documents/
â”‚   â”‚   â”‚   â”œâ”€â”€ route.ts
â”‚   â”‚   â”‚   â””â”€â”€ [id]/route.ts Â· [id]/versions/route.ts
â”‚   â”‚   â””â”€â”€ audit-logs/route.ts
â”‚   â”œâ”€â”€ layout.tsx
â”‚   â””â”€â”€ page.tsx
â”‚
â”œâ”€â”€ components/
â”‚   â”œâ”€â”€ analytics-workspace.tsx      â† Analytics frontend module
â”‚   â”œâ”€â”€ clinics-workspace.tsx        â† Clinic booking oversight module
â”‚   â”œâ”€â”€ crm-workspace.tsx            â† CRM frontend module
â”‚   â”œâ”€â”€ dashboard-api.ts             â† API request helper
â”‚   â”œâ”€â”€ dashboard-shell.tsx          â† Sidebar + header layout
â”‚   â””â”€â”€ login-page.tsx               â† Login form component
â”‚
â”œâ”€â”€ lib/
â”‚   â”œâ”€â”€ admin/
â”‚   â”‚   â””â”€â”€ users.ts
â”‚   â”œâ”€â”€ supabase/
â”‚   â”‚   â”œâ”€â”€ client.ts
â”‚   â”‚   â”œâ”€â”€ server.ts
â”‚   â”‚   â”œâ”€â”€ middleware.ts
â”‚   â”‚   â”œâ”€â”€ auth.ts
â”‚   â”‚   â””â”€â”€ permissions.ts
â”‚   â”œâ”€â”€ db/
â”‚   â”‚   â””â”€â”€ audit.ts
â”‚   â”œâ”€â”€ crm/
â”‚   â”‚   â”œâ”€â”€ partners.ts
â”‚   â”‚   â”œâ”€â”€ contacts.ts            â† internal to Partners Hub
â”‚   â”‚   â”œâ”€â”€ calendar.ts            â† internal to Calendar
â”‚   â”‚   â”œâ”€â”€ tasks.ts               â† internal to Calendar
â”‚   â”‚   â”œâ”€â”€ pipeline.ts
â”‚   â”‚   â”œâ”€â”€ reports.ts             â† internal report queries
â”‚   â”‚   â””â”€â”€ validate-links.ts
â”‚   â”œâ”€â”€ import/
â”‚   â”‚   â”œâ”€â”€ upload.ts
â”‚   â”‚   â”œâ”€â”€ parser.ts
â”‚   â”‚   â”œâ”€â”€ detector.ts
â”‚   â”‚   â”œâ”€â”€ validate.ts
â”‚   â”‚   â”œâ”€â”€ commit.ts
â”‚   â”‚   â””â”€â”€ mapping.ts
â”‚   â”œâ”€â”€ analytics/
â”‚   â”‚   â”œâ”€â”€ performance-overview.ts
â”‚   â”‚   â”œâ”€â”€ daily-performance.ts
â”‚   â”‚   â”œâ”€â”€ therapist-performance.ts
â”‚   â”‚   â””â”€â”€ helpers.ts
â”‚   â”œâ”€â”€ clinics/
â”‚   â”‚   â”œâ”€â”€ bookings.ts
â”‚   â”‚   â””â”€â”€ utilization.ts
â”‚   â”œâ”€â”€ documents/
â”‚   â”‚   â””â”€â”€ documents.ts
â”‚   â”œâ”€â”€ validations/
â”‚   â”‚   â”œâ”€â”€ admin.ts
â”‚   â”‚   â”œâ”€â”€ partners.ts
â”‚   â”‚   â”œâ”€â”€ contacts.ts            â† internal to Partners Hub
â”‚   â”‚   â”œâ”€â”€ calendar.ts            â† internal to Calendar
â”‚   â”‚   â”œâ”€â”€ tasks.ts               â† internal to Calendar
â”‚   â”‚   â”œâ”€â”€ pipeline.ts
â”‚   â”‚   â”œâ”€â”€ import.ts
â”‚   â”‚   â”œâ”€â”€ mapping.ts
â”‚   â”‚   â”œâ”€â”€ analytics.ts
â”‚   â”‚   â”œâ”€â”€ clinics.ts
â”‚   â”‚   â””â”€â”€ documents.ts
â”‚   â””â”€â”€ api/
â”‚       â”œâ”€â”€ response.ts
â”‚       â”œâ”€â”€ errors.ts
â”‚       â””â”€â”€ cache.ts
â”‚
â”œâ”€â”€ types/
â”‚   â”œâ”€â”€ auth.ts
â”‚   â”œâ”€â”€ crm.ts
â”‚   â”œâ”€â”€ analytics.ts
â”‚   â”œâ”€â”€ clinics.ts
â”‚   â”œâ”€â”€ documents.ts
â”‚   â”œâ”€â”€ styles.d.ts
â”‚   â””â”€â”€ supabase.ts              â† auto-generated by Supabase CLI
â”‚
â”œâ”€â”€ constants/
â”‚   â”œâ”€â”€ roles.ts
â”‚   â””â”€â”€ function-permissions.ts
â”‚
â”œâ”€â”€ styles/
â”‚   â””â”€â”€ globals.css              â† migrated from src/styles.css
â”‚
â”œâ”€â”€ middleware.ts                â† Next.js root middleware
â”œâ”€â”€ tailwind.config.js           â† migrated + all brand tokens preserved
â”œâ”€â”€ next.config.mjs
â”œâ”€â”€ tsconfig.json
â”‚
â””â”€â”€ supabase/
    â”œâ”€â”€ config.toml
    â”œâ”€â”€ seed.sql
    â”œâ”€â”€ functions/
    â”‚   â””â”€â”€ commit_import.sql
    â””â”€â”€ migrations/
        â”œâ”€â”€ 001_locations.sql
        â”œâ”€â”€ 002_system_tables.sql
        â”œâ”€â”€ 003_crm_tables.sql
        â”œâ”€â”€ 004_analytics_tables.sql
        â”œâ”€â”€ 005_staging_tables.sql
        â”œâ”€â”€ 006_mapping_tables.sql
        â”œâ”€â”€ 007_rls_policies.sql
        â”œâ”€â”€ 008_indexes.sql
        â”œâ”€â”€ 009_materialized_views.sql
        â”œâ”€â”€ 010_audit_triggers.sql
        â”œâ”€â”€ 011_refresh_triggers.sql
        â”œâ”€â”€ 012_reset_procedure.sql
        â”œâ”€â”€ 013_monthly_targets.sql
        â”œâ”€â”€ 014_phase4_analytics.sql
        â”œâ”€â”€ 015_backend_completion.sql
        â”œâ”€â”€ 016_user_function_permissions.sql
        â”œâ”€â”€ 017_employee_documents_and_clinics.sql
        â””â”€â”€ 018_wp19_wp20_permission_defaults.sql
```

---

## Verification Plan

### Per Work Package
- `tsc --noEmit` â€” zero TypeScript errors
- Zod unit tests â€” happy path + common invalid input cases
- Manual curl testing against local Supabase

### Integration Tests
- **Import pipeline:** Upload CSV â†’ preview â†’ validate â†’ commit â†’ verify production rows + staging cleared
- **Analytics:** Verify MTD/YTD figures match manual SQL on seed data
- **CRM linking:** Create partner â†’ contact â†’ activity â†’ delete partner (verify FK cascade behavior)
- **Documents:** Upload document â†’ publish version â†’ employee opens latest allowed file â†’ archive document
- **Clinics:** Select clinic and period â†’ verify booking totals and utilization by clinic and therapist match appointment data

### RLS
- `staff` cannot read other location's data
- `staff` can read only published employee documents allowed for their role and clinic scope
- `super_admin` can read all locations
- Unauthenticated requests â†’ `401` on all `/api/*` routes
- Wrong `location_id` in JWT â†’ `403` on location-scoped rows
