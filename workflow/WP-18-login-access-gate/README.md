# WP-18 - Login Page & Access Gate

**Status:** Completed
**Depends on:** WP-03, App Router frontend v1

## Scope
Add the v1 frontend sign-in entry point and keep unauthenticated visitors outside analytics and CRM pages.

## Files
- `app/login/page.tsx`
- `components/login-page.tsx`
- `middleware.ts`
- `lib/supabase/middleware.ts`
- `components/dashboard-shell.tsx`

## Tasks
- `[x]` Create the `/login` page for email/password auth
- `[x]` Return signed-in users to a safe in-app destination
- `[x]` Redirect unauthenticated page visits to `/login`
- `[x]` Redirect authenticated `/login` visits into the workspace
- `[x]` Leave API route auth responses in API form
- `[x]` Keep sign-out available from the dashboard shell

## Acceptance Criteria
- Analytics and CRM pages are not visible without a valid session
- The login page is reachable without the dashboard chrome
- Login keeps the user's intended in-app destination
- API clients receive auth errors from protected API routes
