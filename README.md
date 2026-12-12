# Travel-Web

Nepal Domestic Travel Website & Custom-Trip Operations Platform.

## Repository Layout

- [database/](file:///c:/Users/hp/OneDrive/Desktop/Travel-web/database/README.md) — PostgreSQL 15+ schema, ordered migrations (`0001`–`0010`), Nepal pilot seed data, transactional SQL tests, backup/restore verification scripts, and ERD/state-machine documentation.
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
