# Travel-Web Database (`database/`)

Production-grade **PostgreSQL 15+** schema, migrations, seeds, automated SQL constraint tests, backup/restore scripts, and architecture documentation.

## Folder Structure

```text
database/
├── docs/
│   ├── data-dictionary.md     # Conventions (paisa money, UUID FKs, cost isolation)
│   ├── erd.md                 # Entity-relationship diagram & relational rules
│   └── state-machines.md      # Enquiry, reservation & payment verification lifecycles
├── migrations/                # Forward-only ordered SQL migrations (0001..0010)
├── seeds/                     # Idempotent Nepal pilot destinations, hotels, rates & staff
├── tests/                     # Transactional SQL test suites (always rolled back)
└── scripts/
    ├── validate-sql.mjs       # Static SQL syntax, transaction & money-type validator
    ├── migrate.ps1            # Idempotent migration + seed + test runner
    ├── backup.ps1             # pg_dump custom-format backup script
    └── restore-test.ps1       # Automated restore verification into a scratch DB
```

## Quick Start (Local Docker)

```powershell
# 1. Copy environment template
Copy-Item .env.example .env

# 2. Start PostgreSQL 16 + Adminer
docker compose up -d

# 3. Apply all migrations, seed Nepal pilot data, and run DB tests
.\database\scripts\migrate.ps1 -Seed -RunTests
```

## Deploying to Supabase PostgreSQL

All migrations in `database/migrations/` are compatible with Supabase PostgreSQL:
- `0010_views_and_rls.sql` automatically checks both `app.current_user_id` session variables and Supabase `request.jwt.claims`.
- You can apply the ordered files directly via `psql "$SUPABASE_DB_URL"` or mirror `database/migrations/*.sql` into `supabase/migrations/`.

## Verification & Quality Gates

```powershell
# Static validation (no DB required)
node .\database\scripts\validate-sql.mjs

# Backup & restore drill (PDF 1 Quality Gate)
.\database\scripts\backup.ps1
.\database\scripts\restore-test.ps1 -BackupFileName "<generated-file.dump>"
```
