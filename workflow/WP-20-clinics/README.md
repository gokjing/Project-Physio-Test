# WP-20 - Clinics

**Status:** Completed
**Depends on:** WP-11 analytics appointment storage

## Scope
Show booking pressure by visible clinic location and therapist utilization for the selected location and date range.

## Files
- `supabase/migrations/017_employee_documents_and_clinics.sql`
- `lib/clinics/bookings.ts`
- `lib/clinics/utilization.ts`
- `lib/validations/clinics.ts`
- `app/api/clinics/locations/route.ts`
- `app/api/clinics/bookings/route.ts`
- `app/api/clinics/utilization/route.ts`
- `components/clinics-workspace.tsx`
- `app/(dashboard)/clinics/overview/page.tsx`

## Tasks
- `[x]` Add clinic capacity settings with 8 slots/day fallback capacity
- `[x]` Add network summary, booking trend, and therapist utilization APIs
- `[x]` Add clinic selection, day/week/month booking trend, and utilization table UI
- `[x]` Surface lower-pressure visible centers when the selected clinic is highly booked
- `[x]` Apply migrations to the configured database

## Acceptance Criteria
- Permitted users can compare visible clinic booking pressure
- Selected clinic booking and utilization calculations stay location scoped
- Therapist rows expose booked, completed, cancelled, and available slot counts
