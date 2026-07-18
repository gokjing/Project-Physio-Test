# WP-02 · Supabase Setup

**Status:** ⬜ Not started
**Depends on:** WP-01 (migrations must exist first)
**Blocks:** WP-03, WP-09

#### Scope
Initialize Supabase project locally and in cloud. Create client wrappers. Configure Storage.

#### Tasks
- `[ ]` Install Supabase CLI and initialize project (`supabase init`)
- `[ ]` Create `.env.local` with: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `[ ]` Create `.env.example` (placeholder values, committed to git)
- `[ ]` Create `lib/supabase/client.ts` — browser-side Supabase client (anon key)
- `[ ]` Create `lib/supabase/server.ts` — server-side client (service role, for API routes only)
- `[ ]` Create `lib/supabase/middleware.ts` — session cookie refresh on every request
- `[ ]` Create Storage buckets: `crm-documents` (private), `erp-imports` (private)
- `[ ]` Apply all migrations via `supabase db push`
- `[ ]` Generate TypeScript types: `supabase gen types typescript --local > types/supabase.ts`

#### Acceptance Criteria
- `supabase db push` succeeds
- Browser client connects and returns data from `locations` table
- Server client bypasses RLS and can read any row
- Types file generated with all 30+ tables represented
