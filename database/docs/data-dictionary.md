# Data Dictionary & Engineering Conventions

## 1. Core Standards
- **Engine**: PostgreSQL 15+ (compatible with Supabase PostgreSQL, Neon, RDS, and self-hosted Docker/VPS).
- **Primary Keys**: `UUID` (`gen_random_uuid()`) across domain tables; `BIGINT GENERATED ALWAYS AS IDENTITY` for high-volume append-only `audit_events`.
- **Monetary Values**: Stored strictly as **`BIGINT` in integer paisa** (`100 paisa = 1 NPR`) paired with ISO-4217 `currency` (`CHAR(3)`, default `'NPR'`). Floating-point types (`FLOAT`, `REAL`, `DOUBLE PRECISION`, `MONEY`) are prohibited.
- **Tax & Service Rates**: Stored in basis points (`INTEGER`), e.g. `1300` = `13.00%` VAT.
- **Timestamps**: Stored in `TIMESTAMPTZ` (UTC internally; `Asia/Kathmandu` session-friendly).
- **Files & Media**: Stored in object storage (Supabase Storage / Cloudflare R2 / AWS S3). PostgreSQL stores metadata and URLs in `public.documents`.

## 2. Schema Modules

| Migration | Module | Tables |
| :--- | :--- | :--- |
| `0001` | Extensions & Types | `schema_migrations`, 18 domain `ENUM` types |
| `0002` | Auth & CRM | `users`, `customers`, `trip_enquiries` |
| `0003` | Destinations & Catalog | `destinations`, `packages`, `package_itineraries`, `blog_posts` |
| `0004` | Suppliers & Rates | `suppliers`, `hotels`, `room_types`, `transport_services`, `activities`, `rate_contracts`, `partner_availability_blocks` |
| `0005` | Availability & Proposals | `availability_requests`, `proposals`, `proposal_days`, `proposal_lines`, `proposal_revisions` |
| `0006` | Bookings & Payments | `coupons`, `bookings`, `reservations`, `payments` |
| `0007` | Docs, Reviews & Audit | `documents`, `reviews`, `saved_trips`, `notifications`, `audit_events` |
| `0008` | Performance & Integrity | Composite, partial, GIN & full-text indexes; partial unique constraints |
| `0009` | Automation & Guards | `updated_at`, ref code generators, quote totals engine, state guard, payment sync, audit trail |
| `0010` | Isolation & Security | Customer-safe views (`v_customer_proposal_lines`, `v_customer_proposals`) & RLS policies |
| `0011` | Fix | Corrects `assign_reference_code()` so inserts into `suppliers`, `proposals` and `bookings` no longer fail |

## 3. Sensitive Column Isolation
| Internal-Only Columns | Accessible To | Hidden From |
| :--- | :--- | :--- |
| `rate_contracts.net_rate_paisa`, `tax_rate_bps`, `service_charge_bps` | Internal staff (`is_internal_staff()`) | Travelers, public API, external partners |
| `proposal_lines.net_cost_paisa`, `markup_paisa` | Internal staff (`v_staff_proposal_margins`) | Customer proposal view (`v_customer_proposal_lines`) |
| `suppliers.payout_details`, `pan_vat_number` | Admin, Finance, Manager | Public / travelers |
