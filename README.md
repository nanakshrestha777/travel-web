
# Travel-Web

Nepal Domestic Travel Website & Custom-Trip Operations Platform.

## Repository Layout

- [database/](file:///c:/Users/hp/OneDrive/Desktop/Travel-web/database/README.md) — PostgreSQL 15+ schema, ordered migrations (`0001`–`0010`), Nepal pilot seed data, transactional SQL tests, backup/restore verification scripts, and ERD/state-machine documentation.
- [api/](api/README.md) — REST API (Node.js 22, Express, `pg`) for the website, traveler accounts, and staff operations.
- [frontend/](frontend/README.md) — ABS Tour website (Next.js, TypeScript). Home page only so far; tours and destinations come from the API.
- [frontend-simple/](frontend-simple/README.md) — The same home page in plain HTML, CSS and JavaScript, kept as a backup.
- [docker-compose.yml](file:///c:/Users/hp/OneDrive/Desktop/Travel-web/docker-compose.yml) — Local PostgreSQL 16 (`Asia/Kathmandu` timezone) and Adminer UI.
- [.env.example](file:///c:/Users/hp/OneDrive/Desktop/Travel-web/.env.example) — Database connection template.

## Database Quick Start

1. Copy `.env.example` to `.env`.
2. Start PostgreSQL with Docker:
   ```powershell
   docker compose up -d
   ```
3. Run migrations, seeds, and constraint tests:
   ```powershell
   .\database\scripts\migrate.ps1 -Seed -RunTests
   ```
4. Run static SQL validation anytime (works without Docker/Postgres):
   ```powershell
   node .\database\scripts\validate-sql.mjs
   ```
# Nepal domestic travel website

A website in English and Nepali where people plan and book trips inside Nepal: tour packages,
hotels and transport. This is the baseline plan, based on the client proposal revised
8 December 2026. The repository has the folder structure only; no code has been written yet.

## Requirements

| | Version | Used for |
|---|---|---|
| Node.js | 24 LTS | Backend, and running the frontend |
| TypeScript | 6 | Backend and frontend |
| pnpm | 12 | Packages |
| PostgreSQL | 17 | Database |
| Redis | 7 | Background jobs, limits on OTP requests |
| Docker | any recent | Running PostgreSQL and Redis locally |

To agree in week 4: the backend framework (NestJS suggested), the database library (Drizzle
suggested) and the frontend framework (Next.js suggested, so pages show up well in search).

Accounts needed from outside: eSewa and Khalti merchant accounts, an SMS provider with an
approved sender name, an email service, maps, a domain and hosting.

## Folder structure

    database/
      schema/            table definitions
      migrations/        every change to the database, in order
      seeds/             starting data, such as the seven provinces
      scripts/           backup and restore

    backend/
      src/
        config/          environment variables and app settings
        common/          code shared by modules: errors, login checks, validation
        jobs/            background work: expire unpaid bookings, re-check payments
        modules/
          auth/          OTP and email login
          users/         profiles, saved travellers, staff roles
          catalogue/     destinations, packages, departures, hotels, transport, partners
          bookings/      bookings, requests, cancellations, flight enquiries
          payments/      payment links, refunds, invoices
            gateways/    one file for each gateway
          promotions/    offers and coupons
          content/       blog, banners, testimonials, FAQ, legal pages
          notifications/ SMS and email
          reports/       dashboard figures, daily payment report
      tests/
        unit/
        integration/     tests that use a real database

    frontend/
      public/            images and icons
      src/
        app/
          site/          public pages, booking and checkout
          account/       traveller login, profile, My bookings
          admin/         staff panel
        components/      shared buttons, forms, cards
        features/        larger pieces, such as search and the booking form
        i18n/            English and Nepali text
        lib/             API calls, price and date formatting
        styles/

## Scope

Phase 1, at launch:

- Tour packages with fixed dates and seat counts, booked and paid online
- Hotels, tourist buses and vehicle hire: the traveller requests, staff confirm, then the
  traveller pays through a link
- Flights by enquiry form
- Two payment gateways, proposed as eSewa and Khalti
- Cancellation requests; staff send the refund and record it
- Admin panel for content, bookings, payments and staff roles
- Blog, offers and coupons
- 10 destinations, 20 packages and 30 hotels

Phase 2, once outside agreements are in place: live flight and bus seats, instant hotel
booking, partner logins, social login, reviews, wishlist, automatic refunds, more gateways.

## Schedule

| Weeks | Step | Result |
|---|---|---|
| 1-3 | Requirements | SRS and Phase 1 feature list |
| 4 | Planning | Scope, cost, schedule and technology agreed |
| 5-8 | Design | Designs, prototype, database design, API list, staging server |
| 9-20 | Development | Six two-week sprints, a demo after each |
| 21-23 | Testing | Full test and client acceptance |
| 24-25 | Soft launch | Live site with invited customers |
| 26-27 | Buffer | Public launch at the end of week 27 |
| 28-30 | Support | Project closure |

### Sprints

| Sprint | Weeks | Work | Done when |
|---|---|---|---|
| 1. Foundation | 9-10 | Login, admin base, home, destinations, two languages | A new user logs in by phone and reads a destination in both languages |
| 2. Catalogue | 11-12 | Packages, hotels, transport, search, and their admin screens | The client adds a real package without our help |
| 3. Booking | 13-14 | Seat holds, requests, flight enquiry, My bookings | Two people try for the last seat and only one gets it |
| 4. Payment | 15-16 | Both gateways, payment links, voucher, invoice, SMS, email, daily report | Success, failure, timeout and double payment all work in sandbox |
| 5. Cancellation and admin | 17-18 | Cancellations, refunds, dashboard, staff roles, coupons | Staff take a booking from request to recorded refund |
| 6. Finishing | 19-20 | Blog, SEO, speed, Nepali text check, fixes | No new features, launch content is in |

The admin panel is built from scratch, which makes sprints 1, 2 and 5 the heaviest. Check the
12 weeks against this before the schedule is signed off in week 4.

## Rules to build by

- A departure can't be oversold, and a booking can't have two successful payments. The
  database enforces both
- Prices are worked out on the backend and stored in paisa as whole numbers
- A payment counts only after the gateway's own server confirms it
- If payment arrives after the seat hold has expired, take the seat again if it is free.
  Otherwise refund
- Booking, price and payment code always comes with tests

## Questions for the client

1. What is the start date?
2. How long do staff have to confirm a hotel or transport request, including on holidays?
3. How long is a seat held while someone pays? Suggested: 20 minutes
4. Full payment only, or deposits too?
5. What are the cancellation charges?
6. Can a paid booking be changed, and who pays the difference?
7. Is an account needed to book?
8. Are there child prices or a minimum group size?
9. What does the tax office require on invoices? The client's accountant should confirm
10. Who supports the site in weeks 31 to 40? The project closes in week 30, but free bug
    fixes run for 90 days after launch
11. Can the SMS sender name be approved by week 9? OTP login depends on it
=======

## API Quick Start

```bash
cd api
npm install
npm run db:seed      # migrations + seed data (cross-platform alternative to migrate.ps1)
npm run dev          # http://localhost:4000/api/v1
```

See [api/README.md](api/README.md) for endpoints, auth, and configuration.
