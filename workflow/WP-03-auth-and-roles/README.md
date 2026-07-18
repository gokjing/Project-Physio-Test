# WP-03 · Authentication & User Roles

**Status:** ⬜ Not started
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
- `[ ]` Define role enum in `constants/roles.ts`: `super_admin | admin | manager | staff`
- `[ ]` Define `AuthUser` type in `types/auth.ts`: `{ id, email, role, location_id, full_name }`
- `[ ]` Write `lib/supabase/auth.ts`:
  - `signIn(email, password)` → returns session
  - `signOut()` → clears session
  - `getSession()` → returns current session or null
  - `getCurrentUser()` → returns `AuthUser` from JWT claims
- `[ ]` Write `lib/supabase/permissions.ts`:
  - `requireAuth(req)` → throws `401` if no session
  - `requireRole(req, roles[])` → throws `403` if role not in list
  - `requireLocation(req, location_id)` → throws `403` if location mismatch
- `[ ]` Write `middleware.ts`:
  - Intercept all `/api/*` routes
  - Refresh session cookie
  - Redirect unauthenticated requests to `401`
- `[ ]` Write `POST /api/auth/login/route.ts`
- `[ ]` Write `POST /api/auth/logout/route.ts`
- `[ ]` Write `GET /api/auth/me/route.ts` → returns `AuthUser`
- `[ ]` Set up Supabase Auth hook to auto-create `user_profiles` row on new user signup
- `[ ]` Set up custom JWT hook to embed `role` and `location_id` from `user_profiles`

#### Acceptance Criteria
- `POST /api/auth/login` with valid creds returns session cookie
- `GET /api/crm/partners` without session returns `401`
- `GET /api/auth/me` with valid session returns `{ id, email, role, location_id }`
- JWT claims include `role` and `location_id`

---

## Phase 2 — CRM Backend

> All CRM routes follow the same pattern. Each module section is intentionally short — refer to `implementation_plan.md` only if you need schema details.
