# WP-09 · Import: Upload & Preview

**Status:** ⬜ Not started
**Depends on:** WP-02, WP-03
**Blocks:** WP-10

#### Files to create
- `lib/import/parser.ts`
- `lib/import/detector.ts`
- `lib/import/upload.ts`
- `app/api/import/upload/route.ts`
- `app/api/import/preview/route.ts`

#### Tasks
- `[ ]` Install deps: `papaparse` (CSV), `xlsx` (Excel), `@types/papaparse`
- `[ ]` Write `lib/import/detector.ts`:
  - Filename → table type mapping (patients/appointments/invoices/payments/services/therapists)
  - Returns `ImportType` enum value or `unknown`
- `[ ]` Write `lib/import/parser.ts`:
  - `parseCSV(buffer, filename)` → `{ columns, rows }`
  - `parseXLSX(buffer, filename)` → `{ columns, rows }`
  - Auto-detect format by file extension
- `[ ]` Write `lib/import/upload.ts`:
  - Parse file
  - Detect type
  - Upload raw file to Supabase Storage `erp-imports` bucket
  - Insert staging rows into appropriate `staging_*` table
  - Create `import_logs` row with `status = 'pending'`
  - Return `{ import_log_id, detected_type, columns, preview_rows (first 10) }`
- `[ ]` Write `POST /api/import/upload` — multipart handler
- `[ ]` Write `GET /api/import/preview?import_log_id=UUID` — returns staging rows + columns

#### Acceptance Criteria
- Upload `patients.csv` → `detected_type = 'patients'`, staging rows created
- Upload `appointments.xlsx` → parsed correctly, staging rows created
- Unrecognized filename → `400` with clear error message
- Preview returns first 10 rows with correct column names
