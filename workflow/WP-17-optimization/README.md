# WP-17 · Optimization

**Status:** ⬜ Not started
**Depends on:** All previous WPs complete

#### Files to create
- `lib/api/response.ts`
- `lib/api/errors.ts`
- `lib/api/cache.ts`

#### Tasks
- `[ ]` Write standardized response helpers in `lib/api/response.ts`:
  - `ok(data, meta?)` → `{ data, meta }`
  - `err(message, code, details?)` → `{ error, code, details }`
  - `paginated(data, total, page, limit)` → `{ data, meta: { total, page, limit, pages } }`
- `[ ]` Write typed error classes in `lib/api/errors.ts`:
  - `AppError`, `NotFoundError`, `UnauthorizedError`, `ForbiddenError`, `ValidationError`
- `[ ]` Write cache wrapper in `lib/api/cache.ts`:
  - Wrap `unstable_cache` from Next.js
  - Default TTL: 5 minutes for analytics routes
  - Cache key: `[route, location_id, from, to]`
- `[ ]` Apply cache wrapper to all 3 analytics routes
- `[ ]` Review all CRM list endpoints for N+1 queries — replace with JOINs where found
- `[ ]` Run `EXPLAIN ANALYZE` on slowest queries, add missing indexes to migration `008_indexes.sql`
- `[ ]` Backfill standardized response shape to all existing route handlers

#### Acceptance Criteria
- All API responses use consistent `{ data }` or `{ error, code }` shape
- Analytics routes return cached response on second identical request (< 1ms)
- No N+1 queries in CRM list endpoints (verified via query logging)

---

## Notes & Decisions Log

| Date | Decision |
|---|---|
| 2026-05-20 | Migrating from Vite to Next.js 14 App Router |
| 2026-05-20 | Multi-location architecture with `location_id` on all tables |
| 2026-05-20 | ERP CSV headers consistent per filename — no dynamic column mapping needed |
| 2026-05-20 | Therapist utilization = completed_sessions / (working_days × 8) × 100 |
| 2026-05-20 | Color palette from existing Vite app preserved verbatim in Next.js Tailwind config |
