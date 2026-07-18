# WP-10 · Import: Validate & Commit

**Status:** ⬜ Not started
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
- `[ ]` Write Zod schemas in `lib/validations/import.ts` for each staging type:
  - `StagingPatientSchema`, `StagingAppointmentSchema`, `StagingInvoiceSchema`, etc.
  - Include required fields, date format, numeric ranges, enum values
- `[ ]` Write `lib/import/validate.ts`:
  - Load all staging rows for `import_log_id`
  - Run Zod schema per row
  - Write `validation_errors` jsonb + set `is_valid` flag per row
  - Update `import_logs`: `{ status: 'validated'|'failed', error_summary: { valid, invalid, errors[] } }`
- `[ ]` Write `supabase/functions/commit_import.sql` PostgreSQL function:
  - Accept `import_log_id` param
  - Check `import_logs.status = 'validated'`
  - Apply mapping table lookups to resolve FKs
  - UPSERT from staging to production (natural key: `patient_code`, `invoice_number`, etc.)
  - Delete staging rows
  - Update `import_logs.status = 'committed'`
  - Call `refresh_analytics_views()`
  - Full rollback on any error
- `[ ]` Write `lib/import/commit.ts` — calls the PostgreSQL function via RPC
- `[ ]` Write route handlers: validate, commit, logs (paginated list)

#### Acceptance Criteria
- Valid CSV validates cleanly, `import_logs.status = 'validated'`
- Row with missing required field gets `validation_errors` populated, `is_valid = false`
- Commit moves valid rows to production, staging rows deleted, views refreshed
- Commit with any invalid rows returns `400` (blocked)
- Duplicate rows upserted (not duplicated) based on natural key
