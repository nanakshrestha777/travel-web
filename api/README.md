# Travel-Web API (`api/`)

REST API over the PostgreSQL schema in [`../database`](../database/README.md). Node.js 22+, Express 5, `pg`, zod.

## Quick start

```bash
cp .env.example .env            # repo root; then set JWT_SECRET
docker compose up -d            # PostgreSQL on :5432
cd api
npm install
npm run db:seed                 # applies migrations + development seed data (npm run db:migrate for migrations only)
npm run user:create -- admin@travelweb.example.np administrator   # sets a password; seed staff have none
npm run dev                     # http://localhost:4000
```

Check it: `curl localhost:4000/health` and `curl "localhost:4000/api/v1/packages?limit=2"`.

Configuration is read from the repo-root `.env` (see [`.env.example`](../.env.example)). `DATABASE_URL` and `JWT_SECRET` are required.

## Conventions

- Base path `/api/v1`. JSON in, JSON out.
- **Money** is always an integer number of **paisa** (`100 paisa = 1 NPR`), in fields ending `_paisa`.
- **Dates** are `YYYY-MM-DD` strings; timestamps are ISO-8601 UTC.
- **Auth**: `POST /auth/login` returns a JWT; send it as `Authorization: Bearer <token>`.
- **Lists** accept `?page=&limit=` (limit ≤ 100) and return `{ data, page, limit, total }`.
- **Errors** are `{ "error": { "code", "message", "details"? } }`:

| Status | Meaning |
| :--- | :--- |
| 400 | Validation failed (`details` lists the fields) |
| 401 / 403 | Not signed in / role not permitted |
| 404 | Not found (also returned for records that belong to someone else) |
| 409 | Conflict: duplicate, wrong state for the action, or record still referenced |
| 422 | Database business rule rejected it (state machine, CHECK constraint, coupon) |
| 429 | Rate limited |

## Endpoints

### Public (no token)

| Method & path | Purpose |
| :--- | :--- |
| `GET /destinations`, `GET /destinations/:slug` | Published destinations; detail includes its packages |
| `GET /packages` | Catalogue. Filters: `destination`, `theme`, `difficulty`, `min_price_paisa`, `max_price_paisa`, `min_days`, `max_days`, `featured`, `q`, `sort` (`featured`, `price_asc`, `price_desc`, `rating`, `duration`) |
| `GET /packages/:slug` | Package with itinerary and published reviews |
| `GET /blog`, `GET /blog/:slug` | Published posts |
| `POST /enquiries` | "Plan My Trip". Body: trip fields + `customer {full_name, phone and/or email}`. A signed-in traveler may omit `customer`. Returns `reference_code` |
| `GET /proposals/shared/:token` | Customer view of a sent proposal (sell prices only) |
| `POST /proposals/shared/:token/approve` | `{approved_by_name, accept_terms: true}` |
| `POST /proposals/shared/:token/request-changes` | `{change_summary}` |

### Auth

`POST /auth/register` (traveler sign-up), `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password`.

### Traveler (`/me`, any signed-in user)

`GET|PATCH /me`, `GET /me/enquiries`, `GET /me/enquiries/:id`, `GET /me/proposals/:id`, `GET /me/bookings`, `GET /me/bookings/:id` (with payments), `GET /me/saved-trips`, `PUT|DELETE /me/saved-trips/:packageId`, `POST /me/reviews`.

### Staff (`/staff`, internal roles only)

| Path | Notes | Write roles |
| :--- | :--- | :--- |
| `/staff/enquiries` | List/search, detail (with availability, proposals, bookings), create, `PATCH` status/assignment/trip fields | any staff |
| `/staff/proposals` | Create draft (`days` + `lines`), `PATCH` draft, `POST /:id/send` (returns the share token **once**), `POST /:id/revise` (next version), `POST /:id/revisions` | administrator, manager, travel_consultant |
| `/staff/bookings` | `POST {proposal_id, deposit_required_paisa, coupon_code?}` from an approved proposal; `PATCH` status (`BOOKING_CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) | administrator, manager, travel_consultant, reservation_officer |
| `/staff/payments` | `POST` (needs `Idempotency-Key` header or `idempotency_key`), `POST /:id/verify`, `/:id/fail`, `/:id/refund` | administrator, manager, finance |
| `/staff/customers` | CRUD | any staff |
| `/staff/destinations`, `/packages`, `/package-itineraries`, `/blog-posts`, `/reviews` | Content CRUD; reviews are moderation only | administrator, manager, travel_consultant |
| `/staff/suppliers`, `/hotels`, `/room-types`, `/transport-services`, `/activities`, `/partner-availability-blocks` | Supplier directory | administrator, manager, reservation_officer |
| `/staff/rate-contracts` | Confidential net rates | administrator, manager |
| `/staff/availability-requests`, `/staff/reservations` | Supplier checks and holds | administrator, manager, travel_consultant, reservation_officer |
| `/staff/coupons` | Promo codes | administrator, manager |
| `/staff/documents` | File metadata (bytes live in object storage) | any staff |
| `/staff/users` | List (any staff); create and `PATCH` role/status/password | administrator |
| `/staff/audit-events` | Read-only audit trail | read: administrator, manager, finance |

Table-backed resources share one shape: `GET /` (filters by the obvious foreign keys and status, `?q=` search), `GET /:id`, `POST /`, `PATCH /:id`, and `DELETE /:id` where deletion makes sense.

## The quoting workflow

1. `POST /enquiries` → enquiry `ENQUIRY_NEW`.
2. Staff `POST /staff/proposals` → draft v1; the enquiry moves to `PROPOSAL_DRAFT`.
3. `POST /staff/proposals/:id/send` → `QUOTE_SENT`, returns `share_token`. Put it in the link you send the customer.
4. Customer opens `GET /proposals/shared/:token` and either approves or requests changes. For changes, staff call `/revise`, edit the new draft, and send again; the earlier version becomes `SUPERSEDED`.
5. `POST /staff/bookings` → booking `AWAITING_DEPOSIT`, enquiry `PAYMENT_PENDING`.
6. Finance records and verifies payments. Only verified payments count; the database updates `paid_amount_paisa` and the booking status.
7. `PATCH /staff/bookings/:id {status: "BOOKING_CONFIRMED"}` once a deposit is in.

Enquiry status moves are validated by the database state machine ([state-machines.md](../database/docs/state-machines.md)); an illegal move returns 422.

## Security model

- The API is the trusted tier. It connects with the database owner role, which **bypasses the RLS policies** in migration `0010`, and enforces the same rules itself: role checks on every staff route and ownership scoping on every `/me` query. To have RLS enforced as a second layer, connect with a non-owner role; the API already sets `app.current_user_id` / `app.current_user_role` on every write transaction, which is what the policies and the audit triggers read.
- Customer-facing responses are built from `v_customer_proposals` / `v_customer_proposal_lines`, so net cost, markup and supplier ids cannot leak through them. `suppliers.payout_details` and `pan_vat_number` are returned only to administrator, finance and manager.
- Passwords are bcrypt hashes. Proposal share tokens are random 256-bit values; only their SHA-256 hash is stored.
- Login, registration, public enquiry and share-link endpoints are rate limited per IP. Set `TRUST_PROXY` correctly behind a load balancer or every client will share one limit.

## Tests

End-to-end tests run against a real database and leave rows behind, so they use a separate `TEST_DATABASE_URL`:

```bash
createdb travel_web_test        # or any disposable database
NODE_ENV=test npm run db:seed
npm test
```

## Not implemented yet

- **Online gateway payments** (eSewa/Khalti/Stripe initiation and server-to-server callbacks). Payments are recorded and verified by finance staff; a gateway integration needs merchant credentials.
- **MFA**. `users.mfa_enabled` is stored but not enforced at login.
- **Partner portal**. Users with role `partner` can sign in but have no routes.
- **Email verification / password reset**, and sending notifications (the `notifications` table is untouched).
- **File upload**. `/staff/documents` stores metadata for files already placed in object storage.
