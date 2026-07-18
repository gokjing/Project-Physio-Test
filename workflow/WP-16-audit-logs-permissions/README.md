# WP-16 · Audit Logs & Permissions

**Status:** ⬜ Not started
**Depends on:** WP-03 (auth must work), WP-01 (triggers must be set up)

#### Files to create
- `lib/db/audit.ts`
- `app/api/audit-logs/route.ts`

#### Tasks
- `[ ]` Verify audit triggers fire correctly (test via Supabase SQL editor: update a partner, check `audit_logs`)
- `[ ]` Write `lib/db/audit.ts`:
  - `listAuditLogs(locationId, filters)` — paginated, filter by table_name/user_id/date
  - `getAuditLog(id)` — single log with full diff
- `[ ]` Write `GET /api/audit-logs` — admin-only (`requireRole(['admin', 'super_admin'])`)
- `[ ]` Review all RLS policies from `007_rls_policies.sql` — confirm all tables covered
- `[ ]` Test: `staff` user cannot read another location's data
- `[ ]` Test: `super_admin` can read all locations

#### Acceptance Criteria
- `UPDATE partners SET name=... WHERE id=...` → row appears in `audit_logs` with old/new data
- `GET /api/audit-logs` with `staff` role → `403`
- `GET /api/audit-logs` with `admin` role → paginated results
