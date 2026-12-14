# Travel-Web

Nepal Domestic Travel Website & Custom-Trip Operations Platform.

## Repository Layout

- [database/](file:///c:/Users/hp/OneDrive/Desktop/Travel-web/database/README.md) — PostgreSQL 15+ schema, ordered migrations (`0001`–`0010`), Nepal pilot seed data, transactional SQL tests, backup/restore verification scripts, and ERD/state-machine documentation.
- [api/](api/README.md) — REST API (Node.js 22, Express, `pg`) for the website, traveler accounts, and staff operations.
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

## API Quick Start

```bash
cd api
npm install
npm run db:seed      # migrations + seed data (cross-platform alternative to migrate.ps1)
npm run dev          # http://localhost:4000/api/v1
```

See [api/README.md](api/README.md) for endpoints, auth, and configuration.
