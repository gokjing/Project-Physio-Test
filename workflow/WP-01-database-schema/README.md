# WP-01 · Database Schema

**Status:** ⬜ Not started
**Depends on:** Nothing — start here
**Blocks:** WP-02, WP-03, CRM-01 through CRM-04

#### Scope
Write all PostgreSQL migration files. No application code in this WP — pure SQL only.

#### Tasks
- `[ ]` Create `supabase/migrations/001_locations.sql`
  - `id`, `name`, `address`, `timezone`, `status`, `created_at`
- `[ ]` Create `supabase/migrations/002_system_tables.sql`
  - `user_profiles`: id, location_id, full_name, role (enum), avatar_url, created_at
  - `import_logs`: id, location_id, user_id, file_name, detected_type, status (enum), row_count, error_summary (jsonb), created_at
  - `audit_logs`: id, location_id, user_id, action, table_name, record_id, old_data (jsonb), new_data (jsonb), created_at
- `[ ]` Create `supabase/migrations/003_crm_tables.sql`
  - `partners`: id, location_id, company_name, industry, partner_type, status, address, website, notes, created_by, created_at, updated_at
  - `contacts`: id, location_id, partner_id (FK), first_name, last_name, email, phone, job_title, status, notes, created_by, created_at, updated_at
  - `crm_activities`: id, location_id, title, type (enum), status, start_time, end_time, location_text, notes, partner_id (FK), contact_id (FK), opportunity_id (FK), created_by, created_at
  - `crm_opportunities`: id, location_id, title, stage (enum), value, probability, expected_close_date, partner_id (FK), contact_id (FK), notes, created_by, created_at, updated_at
  - `crm_tasks`: id, location_id, title, description, status (enum), priority (enum), due_date, partner_id (FK), contact_id (FK), opportunity_id (FK), assigned_to (FK → user_profiles), created_by, created_at
  - `crm_notes`: id, location_id, content, partner_id (FK), contact_id (FK), opportunity_id (FK), created_by, created_at
  - `crm_documents`: id, location_id, file_name, file_path, mime_type, partner_id (FK), contact_id (FK), opportunity_id (FK), uploaded_by, created_at
- `[ ]` Create `supabase/migrations/004_analytics_tables.sql`
  - `patients`: id, location_id, patient_code (unique per location), first_name, last_name, date_of_birth, gender, source_partner_id (FK → partners), created_at
  - `appointments`: id, location_id, patient_id (FK), therapist_id (FK), service_id (FK), scheduled_at, status (enum: completed/cancelled/no_show), revenue, import_log_id (FK), created_at
  - `services`: id, location_id, service_code, name, category, default_price, created_at
  - `therapists`: id, location_id, therapist_code, full_name, specialization, status, created_at
  - `invoices`: id, location_id, patient_id (FK), appointment_id (FK), invoice_number, amount, issued_at, import_log_id (FK)
  - `payments`: id, location_id, invoice_id (FK), amount_paid, payment_method, paid_at, import_log_id (FK)
- `[ ]` Create `supabase/migrations/005_staging_tables.sql`
  - `staging_patients`, `staging_appointments`, `staging_invoices`, `staging_payments`, `staging_services`, `staging_therapists`
  - Each mirrors production table + adds: `import_log_id`, `validation_errors` (jsonb), `is_valid` (bool)
- `[ ]` Create `supabase/migrations/006_mapping_tables.sql`
  - `partner_mapping`: id, location_id, erp_partner_name, partner_id (FK)
  - `contact_mapping`: id, location_id, erp_contact_ref, contact_id (FK)
  - `service_mapping`: id, location_id, erp_service_code, service_id (FK)
  - `therapist_mapping`: id, location_id, erp_therapist_code, therapist_id (FK)
- `[ ]` Create `supabase/migrations/007_rls_policies.sql`
  - Enable RLS on all tables
  - Location-scoped policies: `location_id = auth.jwt()->'location_id'`
  - super_admin bypass: `auth.jwt()->'role' = 'super_admin'`
- `[ ]` Create `supabase/migrations/008_indexes.sql`
  - Index all FK columns
  - Index filter columns: `status`, `scheduled_at`, `created_at`, `partner_id`, `contact_id`, `therapist_id`
- `[ ]` Create `supabase/migrations/009_materialized_views.sql`
  - `mv_daily_summary`: date, location_id, revenue, visits, new_patients, returning_patients, completed, cancelled, no_show
  - `mv_therapist_summary`: therapist_id, location_id, period_month, completed_sessions, revenue, unique_patients
  - `mv_partner_referrals`: partner_id, location_id, month, referral_revenue, referral_patients
- `[ ]` Create `supabase/migrations/010_audit_triggers.sql`
  - Trigger function `log_audit_event()` — captures old/new row data as jsonb
  - Apply trigger to: partners, contacts, crm_activities, crm_opportunities, crm_tasks, crm_notes
- `[ ]` Create `supabase/migrations/011_refresh_triggers.sql`
  - PostgreSQL function `refresh_analytics_views()` — calls `REFRESH MATERIALIZED VIEW CONCURRENTLY` for all 3 views
  - Called at end of `commit_import` function
- `[ ]` Create `supabase/seed.sql`
  - 1 location, 1 super_admin user, sample partners/contacts, sample therapists/services

#### Acceptance Criteria
- All migrations apply cleanly via `supabase db push` with zero errors
- All FKs resolve without circular dependencies
- RLS blocks cross-location access in Supabase SQL editor test
- Seed data loads successfully
