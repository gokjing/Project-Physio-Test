# WP-14 · Import: Mapping

**Status:** ⬜ Not started
**Depends on:** WP-09
**Blocks:** WP-10 (commit needs mappings resolved)

#### Files to create
- `lib/import/mapping.ts`
- `lib/validations/mapping.ts`
- `app/api/import/mapping/route.ts`

#### Tasks
- `[ ]` Write Zod schema: `CreateMappingSchema` (type, erp_value, internal_id)
- `[ ]` Write `lib/import/mapping.ts`:
  - `getMappings(locationId, type)` — list all mappings of given type
  - `getUnresolvedMappings(locationId, importLogId)` — ERP values with no matching mapping
  - `createMapping(locationId, data)` — creates/updates a mapping entry
  - `applyMappings(locationId, importLogId)` — re-evaluates all staging rows after new mappings added
- `[ ]` Write `GET /api/import/mapping?type=therapist|service|partner|contact`
- `[ ]` Write `POST /api/import/mapping`
- `[ ]` Write `GET /api/import/mapping/unresolved?import_log_id=UUID`

#### Acceptance Criteria
- ERP therapist code `"TH001"` maps to internal therapist UUID
- `getUnresolvedMappings` returns only ERP values with no match
- After creating mapping, `applyMappings` re-validates affected staging rows

---

## Phase 4 — Analytics Backend
