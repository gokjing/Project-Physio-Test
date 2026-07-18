# WP-19 - Documents

**Status:** Completed
**Depends on:** WP-03, Supabase Storage

## Scope
Create a searchable employee document library for SOP, Guidance, Training, Manual, and Other files.

## Files
- `supabase/migrations/017_employee_documents_and_clinics.sql`
- `supabase/migrations/018_wp19_wp20_permission_defaults.sql`
- `lib/documents/documents.ts`
- `lib/validations/documents.ts`
- `app/api/documents/route.ts`
- `app/api/documents/[id]/route.ts`
- `app/api/documents/[id]/versions/route.ts`
- `components/documents-workspace.tsx`
- `app/(dashboard)/documents/library/page.tsx`

## Tasks
- `[x]` Add document tables, categories, version history, RLS, and the private `employee-documents` bucket
- `[x]` Add read and write function permissions and defaults
- `[x]` Add search, upload, signed-open, archive, and version upload APIs
- `[x]` Add the employee library page with category filtering and file search
- `[x]` Apply migrations to the configured database

## Acceptance Criteria
- Employees with `documents.read` can search and open published files
- Admins or users with `documents.write` can manage employee documents
- File links are signed server-side from private storage
