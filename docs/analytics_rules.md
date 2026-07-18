# Analytics Rules

This file is the source of truth for Phase 4 analytics implementation. Use it before working on WP-11, WP-12, WP-13, or any frontend mock that depends on analytics data.

---

## Global Rules

These rules apply to every analytics work package.

### Session Definitions

| Metric concept | Source file/table | Used by | Do not use |
|---|---|---|---|
| `sessions_sold` | `Invoice items` / future `invoice_items` table | Performance Overview, Daily Performance | `Appointments` |
| `sessions_delivered` | `Appointments` / future `appointments` table | Therapist Performance | `Invoice items` |

Performance Overview and Daily Performance measure commercial sales performance. Their session count means sessions sold.

Therapist Performance measures clinical delivery/utilization. Its session count means sessions delivered/completed.

### Dashboard Filters

| Filter | Source | Rule |
|---|---|---|
| Date range | `Invoice items.Invoice Date`, `Appointments.Start Time` | Filter analytics rows inside the selected date range |
| Location | `Invoice items.Business` | Normalize business name to dashboard location |
| Product type | Derived `analytics_category` plus dashboard rollup | Filter by `overall`, `service`, or `product` |
| Service category | `invoice_item_category_mapping.service_category` | Available when product type is `service`; do not default unmapped rows to a category |

Location mapping:

| Source value | Dashboard location |
|---|---|
| `Healing Care Plt` | `Ipoh` |
| Any other value, blank, or null | Needs business decision |

### Product Type

| `Invoice items.Type` | `analytics_category` |
|---|---|
| `Package` | `service` |
| `Billable Item` | `service` |
| `Product` | `product` |
| Any other value, blank, or null | Needs business decision |

Dashboard category behavior:

| Dashboard category | Rule |
|---|---|
| `overall` | Include both `service` and `product` revenue; `sessions_sold` still comes only from service rows |
| `service` | Include service rows only; service rows can contribute to `sessions_sold` |
| `product` | Include product rows only; product rows contribute to revenue but `sessions_sold = 0` |

Only `service` contributes to `sessions_sold`. `product` contributes to revenue, but `sessions_sold = 0`.

### Service Category

When `product_type = service`, the dashboard should expose:

```text
Physiotherapy
Acupuncture
Consultation
Sports Therapy
MSK Rehab
Cardiac Rehab
Neuro Rehab
Stroke Rehab
Home Physio
```

Current rule:

| Source rule | `service_category` |
|---|---|
| `Invoice items.Name` exists in `invoice_item_category_mapping` and maps to `analytics_category = service` | Use mapped `service_category` |
| `Invoice items.Name` is not mapped | null / needs business decision |
| `analytics_category = product` | null |

The mapping table is the source of truth:

```text
invoice_item_category_mapping
- item_name
- item_type
- analytics_category
- service_category
- package_type
- sessions_sold
```

Unmapped rows can still exist for audit, but they must not be silently assigned to `Physiotherapy` or any other specific category.

### Age Group

Calculate age from `Patients.Date of Birth`. For invoice-based analytics, calculate age as of invoice date when possible; otherwise use the selected dashboard end date.

| Age range | `age_group` |
|---|---|
| 0-29 | `0-29` |
| 30-59 | `30-59` |
| 60-74 | `60-74` |
| 75 and above | `75+` |

### Client Source

Keep raw ERP source fields on `patients.referral_type` and
`patients.referral_extra_information`. Create normalized display fields on
`patients` for CRM and analytics reporting:

| Field | Meaning |
|---|---|
| `client_source_category` | Main reporting group: `Referral`, `Walk-In`, `Marketing`, `Social Media`, `Patient Referral`, or `Other` |
| `client_source_label` | Friendly display label for charts and filters |
| `client_source_detail` | Specific ID, person, or campaign source detail |
| `client_source_raw` | Original `referral_extra_information` value |

`client_source_mapping` stores the active `Patients.Referral Type` category
rules. It no longer needs separate rows for each
`Referral Extra Information` prefix.

Legacy referral codes are normalized before source derivation:

| Legacy `Patients.Referral Type` | Stored `referral_type` | Stored `referral_extra_information` |
|---|---|---|
| `1061` | `3616` | `Facebook` |
| `1062` | `3616` | `Google Search` |
| `1138` | `3677` | `CLIN-001` |
| `1139` | `3677` | `CLIN-002` |
| `3312` | `Patient` | Existing extra information |

| `Patients.Referral Type` | `client_source_category` | Default label | Default detail |
|---|---|---|---|
| `3616` | `Social Media` | `Social Media` | null |
| `3676` | `Marketing` | `Marketing` | null |
| `3677` | `Referral` | `Referral` | null |
| `Patient` | `Patient Referral` | `Patient Referral` | null |
| `1140` | `Walk-In` | `Walk-In` | null |
| Any other value, blank, or null | `Other` | `Other` | `Referral Extra Information` (or `Other` if blank) |

`Referral Extra Information` is then used directly for label/detail/raw:

| Category | `referral_extra_information` | `client_source_label` | `client_source_detail` |
|---|---|---|---|
| `Referral` | `CLIN-001` | `Clinical` | `CLIN-001` |
| `Referral` | `NONCLIN-001` | `Non-Clinical` | `NONCLIN-001` |
| `Referral` | Any other value | `Referral` | Full extra information |
| `Marketing` | `Campaign A` | `Marketing` | `Campaign A` |
| `Social Media` | `Facebook - Campaign A` | `Facebook - Campaign A` | `Facebook - Campaign A` |
| `Patient Referral` | `SATHIYAVANI MAHALINGAM` | `SATHIYAVANI MAHALINGAM` | `SATHIYAVANI MAHALINGAM` |
| `Walk-In` | Any value | Full extra information, or `Walk-In` if blank | Full extra information |
| `Other` | Any value | `Other` | Full extra information, or `Other` if blank |

`client_source_raw` always stores the original `referral_extra_information`.

Patient archive status comes from patient imports:

Patient imports may include `Patient No`. `staging_patients.patient_no` stores
that raw value, and patient commit writes it to `patients.patient_no`.
`patients.patient_code` remains the final app identifier; commit uses
`patient_code`, falling back to `patient_no` if needed. `mv_clients` exposes
`patient_no`, `archived`, and `archived_at` for client reporting context.

| CSV `Archived` field | Stored `patients.archived` | Stored `patients.archived_at` |
|---|---|---|
| blank | `false` | null |
| `archived` | `true` | CSV `Archived At`, or migration/import time if blank |

Archived patients do not contribute to client source, referral, performance, or
operations daily analytics.

`mv_clients` carries these normalized source fields at one row per client and
adds `first_visit_sessions` from the client's first invoice. Referral
performance uses `mv_partner_referrals`, a monthly partner/channel rollup built
from `mv_clients` where `client_source_category = 'referral'`.

### Monthly Targets

Targets are stored in `monthly_targets`.

| Column | Meaning |
|---|---|
| `location_id` | Clinic/location the target belongs to |
| `target_month` | First day of the month, formatted as `YYYY-MM-01` |
| `product_type` | Filter dimension: `service` or `product` |
| `service_category` | Filter dimension for service targets, such as `Physiotherapy` or `Acupuncture`; null for product targets |
| `target_revenue` | Full-month revenue target |
| `target_sessions` | Full-month sessions target |

Existing 2026 targets are for the current location, `product_type = service`, and `service_category = Physiotherapy`.

Future targets should be entered at the same level as the dashboard filters:

- `location_id + target_month + product_type + service_category`
- Overall targets are not stored directly; Overall sums the matching service/product target rows.
- Service with all categories sums all service category target rows.
- Service with a selected category uses only that category target.
- Product uses product target rows only.

MTD proration default: use calendar days for the selected month. Public holiday and working-capacity precision is deferred until the basic KPI layer is stable.

---

## WP-11 Rules: Analytics Data Storage

WP-11 creates the normalized analytics storage layer. It should not spread business rules across API routes.

### Required Source Files/Tables

| Analytics area | Source |
|---|---|
| Performance Overview | `Invoices`, `Invoice items`, `Patients`, `monthly_targets` |
| Daily Performance | `Invoices`, `Invoice items`, `Patients`, `monthly_targets` |
| Therapist Performance | `Appointments`, optionally revenue source when reliable |

### Normalized Columns

The analytics layer should expose these normalized fields where relevant:

```text
invoice_number_norm
invoice_number
invoice_id
invoice_datetime_norm
invoice_join_key
invoice_date
invoice_time
invoice_issue_date
invoice_issue_time
invoice_issued_at
patient_id
patient_id_norm
business
location_id
location
dashboard_category
item_type
item_name
analytics_category
service_category
package_type
mapped_sessions_sold
derived_quantity
sessions_sold
revenue
classification_status
date_of_birth
age
age_group
patient_created_at
month_acquired
year_acquired
referral_source
appointment_id
therapist_id
therapist_name
appointment_start
appointment_end
is_completed
delivered_hours
sessions_delivered
```

### Invoice / Invoice Item Join Rules

Revenue split and `sessions_sold` must stay aligned between `Invoices` and `Invoice items`.

Normalize join fields in both source layers before creating analytics views:

| Source | Raw fields | Normalized fields |
|---|---|---|
| `Invoice items` | `Invoice Number`, `Invoice Date`, `Patient ID`, `Business` | `invoice_number_norm`, `invoice_datetime_norm`, `invoice_date`, `invoice_time`, `invoice_join_key`, `patient_id_norm`, `business`, `location_id` |
| `Invoices` | `Invoice Number`, `Issue Date`, `Issue Time`, `Patient ID`, `Business` | `invoice_number_norm`, `invoice_datetime_norm`, `invoice_issue_date`, `invoice_issue_time`, `invoice_issued_at`, `invoice_join_key`, `patient_id_norm`, `business`, `location_id` |

Normalize invoice datetime consistently:

```text
Invoice items.invoice_datetime_norm = parsed datetime from Invoice items.Invoice Date
Invoices.invoice_datetime_norm = parsed datetime from Invoices.Issue Date + Invoices.Issue Time
```

Create one shared join key format:

```text
invoice_join_key = YYYYMMDD HH24:MI:SS + patient_id_norm
```

Example shape:

```text
20260518 14:30:00 PATIENT123
```

Preferred join:

```text
Invoice items.invoice_number_norm = Invoices.invoice_number_norm
AND Invoice items.patient_id_norm = Invoices.patient_id_norm
AND Invoice items.location_id = Invoices.location_id
```

Datetime consistency check:

```text
Invoice items.invoice_datetime_norm = Invoices.invoice_datetime_norm
```

Fallback join, only when invoice number is missing or unreliable:

```text
Invoice items.invoice_join_key = Invoices.invoice_join_key
AND Invoice items.location_id = Invoices.location_id
```

Do not use patient/date-only fallback when multiple invoices exist for the same patient on the same date. `Issue Time` must be preserved as `invoice_issue_time` and combined with `Issue Date` so `Invoices` matches the datetime stored in `Invoice items.Invoice Date`. Date-based analytics can still use `invoice_date` / `invoice_issue_date` after the join is resolved.

### Revenue Storage Rules

| Use case | Source | Rule |
|---|---|---|
| Overall actual revenue | `Invoice items.Total` | Use the same invoice-item source as all revenue views |
| Service/product revenue split | `Invoice items.Total` | Use when filtering or grouping by `analytics_category` |
| Service category revenue | `Invoice items.Total` | Use mapped `service_category` from `invoice_item_category_mapping` |
| Target revenue | `monthly_targets.target_revenue` | Full-month target |

Do not mix revenue sources across KPI views. Overall, service, product, and service-category revenue all use `Invoice items.Total`.

### Archived Data Exclusion Rules

Exclude archived rows before storing or aggregating analytics data.

| Source | Exclusion rule |
|---|---|
| `Invoices` | Exclude when `Archived?` is populated/true or `Archived At` is populated |
| `Invoice items` | Exclude when `Archived?` is populated/true or `Archived At` is populated |
| `Appointments` | Exclude from therapist delivered analytics when `Archived?` is populated/true or `Archived At` is populated |

Archived rows must not contribute to revenue, revenue split, `sessions_sold`, `sessions_delivered`, delivered hours, customer profile, or referral source analytics.

### Invoice Item Category Mapping Rules

`invoice_item_category_mapping` maps `Invoice items.Name` to dashboard category behavior.

| Mapping column | Rule |
|---|---|
| `item_name` | Exact ERP invoice item/package name from `invoice_items.name` |
| `item_type` | Expected ERP type when known, such as `Package`, `Billable Item`, or `Product` |
| `analytics_category` | `service` or `product` |
| `service_category` | Service category used by filters and charts; null for product rows |
| `package_type` | Package grouping used by package distribution |
| `sessions_sold` | Sessions sold per one unit of the mapped invoice item/package; product rows use `0` |

Current mapping index:

| `item_name` | `analytics_category` | `service_category` | `package_type` | `sessions_sold` |
|---|---|---|---|---:|
| `Acupuncture` | service | Acupuncture | Single session | 1 |
| `Acupuncture Threapy` | service | Acupuncture | Single session | 1 |
| `Accupuncture` | service | Acupuncture | Single session | 1 |
| `Acupuncture Therapy` | service | Acupuncture | Single session | 1 |
| `Acupuncture 6 Sessions` | service | Acupuncture | 6ss package | 6 |
| `Acupuncture Therapy (6 sessions)` | service | Acupuncture | 6ss package | 6 |
| `FREE PROMO` | service | Physiotherapy | Free Promo | 1 |
| `New Standard Package (12+1 Session)` | service | Physiotherapy | 12ss package | 13 |
| `New Standard Package (3 sessions)` | service | Physiotherapy | 3ss package | 3 |
| `New Standard Package (6 sessions)` | service | Physiotherapy | 6ss package | 6 |
| `Pain Management Consultation` | service | Consultation | Single session | 1 |
| `Physio (A) Package` | service | Physiotherapy | 3ss package | 3 |
| `PMI-REF-1` | service | Physiotherapy | Free Promo | 1 |
| `Sports Therapy Package (3 session )` | service | Sports Therapy | 3ss package | 3 |
| `Standard Package (New) 12+1 session` | service | Physiotherapy | 12ss package | 13 |
| `Standart Package (New) 12+1 session` | service | Physiotherapy | 12ss package | 13 |
| `Standard Physio 6 Sessions` | service | Physiotherapy | 6ss package | 6 |
| `Standard physiotherapy` | service | Physiotherapy | Single session | 1 |
| `Stroke Package (12 +1 Session)` | service | Physiotherapy | 12ss package | 13 |
| `Theraband` | product | null | 1 Theraband | 0 |
| `Therapy 10` | service | Physiotherapy | 10ss package | 10 |

### Sessions Sold Storage Rules

`sessions_sold` must be derived from `invoice_item_category_mapping.sessions_sold`, joined from `invoice_items.name`, then multiplied by `invoice_items.quantity`.

| `Invoice items.Type` | Storage rule |
|---|---|
| Mapped service row | `analytics_category = service`; `sessions_sold = mapped sessions_sold * source_quantity` |
| Mapped product row | `analytics_category = product`; `sessions_sold = 0`; revenue still counts for product analytics |
| Unmapped row | `classification_status = needs_business_decision`; `service_category = null`; `sessions_sold = null` |

Set `classification_status`:

| Status | Rule |
|---|---|
| `classified` | Item name exists in `invoice_item_category_mapping` |
| `needs_business_decision` | Item name does not exist in `invoice_item_category_mapping` |

For `overall` dashboard results, rows with `classification_status = needs_business_decision` can still contribute overall revenue through `Invoice items.Total`, but they should not silently contribute to category revenue or `sessions_sold` until the business decision is made.

### Completed Appointment Storage Rules

Use `Appointments` only for therapist delivered performance.

Completed appointment rule:

```text
Archived? is empty
AND Archived At is empty
AND Patient Arrived = True
AND Did Not Arrive != True
AND Cancellation Time is empty
```

Delivered time rule:

```text
delivered_hours = End Time - Start Time
```

For completed appointments:

```text
is_completed = true
sessions_delivered = 1
delivered_hours = End Time - Start Time
```

For non-completed appointments:

```text
is_completed = false
sessions_delivered = 0
delivered_hours = 0
```

### Recommended Views / Materialized Views

| View | Purpose | Source |
|---|---|---|
| `mv_invoice_item_analytics` | Row-level normalized invoice item view for invoice joins, revenue split, service/product category, service type, patient enrichment, classification status, and `sessions_sold` | `Invoice items`, `Invoices`, `Patients` |
| `mv_sales_sessions_daily` | Daily revenue and `sessions_sold` for Performance Overview and Daily Performance | `mv_invoice_item_analytics`, `monthly_targets` |

Initial service type rule: invoice item rows with `analytics_category = service` are assigned `service_type = At Center`. Future service type rules can refine this by `item_name`.
| `mv_therapist_performance` | Row-level normalized appointment delivery view with completed status, delivered sessions, delivered hours, therapist, patient, and location fields | `Appointments` |

WP-11 should compute low-level normalized fields and aggregates. WP-12 should compute final ratios, target achievement, and response-specific calculations.

---

## WP-12 Rules: Analytics Calculations

WP-12 converts the WP-11 analytics layer into KPI-ready objects.

### Date Logic

| Concept | Rule |
|---|---|
| MTD | Start of selected month through selected end date |
| YTD | January 1 through selected end date |
| Last FY default | Previous calendar year until a fiscal-year rule is defined |
| MTD target default | `month_target * elapsed_calendar_days / days_in_month` |

### Performance Overview Calculations

| KPI | Calculation source |
|---|---|
| Actual revenue | Sum actual revenue for selected YTD range |
| YTD target revenue | Sum filtered `monthly_targets.target_revenue`; prorate current month if using selected end date |
| YTD target achieved | `actual_revenue / ytd_target_revenue * 100` |
| Actual # sessions | Sum `sessions_sold` for selected YTD range |
| YTD # target sessions | Sum filtered `monthly_targets.target_sessions`; prorate current month if using selected end date |
| YTD # target achieved | `actual_sessions / ytd_target_sessions * 100` |
| YTD avg. price per session | `actual_revenue / actual_sessions` |
| YTD avg. # sessions per client | `actual_sessions / unique_clients` |
| YTD avg. spending per client | `actual_revenue / unique_clients` |
| YTD avg. # purchases per client | `purchase_count / unique_clients` |
| Last FY benchmark averages | Same formulas filtered to previous calendar year |
| Monthly gross revenue | Group actual revenue by month |
| Monthly # sessions | Group `sessions_sold` by month |
| Last FY package distribution | Group last FY service package rows by package/item name or package group |
| YTD package distribution | Group YTD service package rows by package/item name or package group |
| YTD customer profile | Group purchasing clients by `age_group` or acquired cohort, based on dashboard selection |
| YTD referral sources | Group YTD revenue or clients by `referral_source` |

### Daily Performance Calculations

| KPI | Calculation source |
|---|---|
| MTD Actual Sales | Sum actual revenue from start of month through selected end date |
| MTD Target Sales | Calendar-day prorated `target_revenue` for selected month |
| Month Target Sales | Full `target_revenue` for selected month |
| % Target Sales Achieved | `mtd_actual_sales / mtd_target_sales * 100` |
| MTD Performance by daily sales | Group actual revenue by day in selected MTD range |
| MTD # Actual Sessions | Sum `sessions_sold` from start of month through selected end date |
| MTD # Target Sessions | Calendar-day prorated `target_sessions` for selected month |
| Month # Target Sessions | Full `target_sessions` for selected month |
| % # Target Sessions Achieved | `mtd_actual_sessions / mtd_target_sessions * 100` |
| MTD Performance by daily sessions | Group `sessions_sold` by day in selected MTD range |

### Therapist Performance Calculations

| KPI | Calculation source |
|---|---|
| Completed sessions | Count completed appointments |
| Delivered hours | Sum `End Time - Start Time` for completed appointments |
| Maximum capacity hours | `working_days * 8` |
| Utilization rate | `delivered_hours / maximum_capacity_hours * 100` |
| Patient rebooking rate | Patients with more than one completed appointment / unique patients * 100 |
| Avg revenue per session | Therapist revenue / completed sessions, only if revenue join is reliable |

Therapist maximum capacity:

```text
maximum_capacity_per_day = 8 hours
```

### Calculation Safety

Use safe division. If denominator is 0 or null, return 0 unless the frontend contract later requires null.

---

## WP-13 Rules: Analytics APIs

WP-13 exposes stable API contracts for the frontend.

### Shared Query Parameters

| Param | Applies to | Rule |
|---|---|---|
| `from` | all analytics endpoints | ISO date, optional for Performance Overview if default range is implemented |
| `to` | all analytics endpoints | ISO date, optional for Performance Overview if default range is implemented |
| `location` or `location_id` | all analytics endpoints | Use dashboard location or internal location id consistently |
| `product_type` | Performance Overview, Daily Performance | `overall`, `service`, or `product` |
| `service_category` | Performance Overview, Daily Performance | Applies only when `product_type = service` |
| `therapist_id` | Therapist Performance | Optional filter |

### Filter Behavior

| Filter | Behavior |
|---|---|
| `product_type = overall` | Include `service` and `product` revenue; sessions still come only from service rows |
| `product_type = service` | Include service rows only |
| `product_type = product` | Include product rows only; `sessions_sold = 0` |
| `service_category` | Only applies to service rows; include rows whose mapped `service_category` equals the selected category |
| service category with no mapped item names | Return empty KPI/chart data for that category |

### Endpoints

| Endpoint | Source function | Response |
|---|---|---|
| `/api/analytics/performance-overview` | `getPerformanceOverview` | YTD actuals, targets, achieved rates, averages, benchmarks, monthly charts, package/customer/referral datasets |
| `/api/analytics/daily-performance` | `getDailyPerformance` | MTD cards for sales/sessions and daily trend arrays |
| `/api/analytics/therapist-performance` | `getTherapistPerformance` | Therapist rows with completed sessions, delivered hours, utilization, rebooking, and revenue fields when available |

### Response Naming

Use consistent names for frontend integration:

```text
sessions_sold
sessions_delivered
delivered_hours
analytics_category
service_category
location
referral_source
age_group
product_type
target_revenue
target_sessions
```

### Error Behavior

| Case | Response |
|---|---|
| Invalid date params | `400` validation error |
| Invalid `product_type` | `400` validation error |
| Invalid `service_category` | `400` validation error |
| Unknown location | `400` or empty data, to be decided before implementation |
| No matching data | Valid empty KPI response with zeros/empty arrays |
