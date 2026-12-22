<#
.SYNOPSIS
    Applies pending SQL migrations, optional seeds, and verification tests to PostgreSQL.
.DESCRIPTION
    Supports either local `psql` or the Docker Compose `travel_web_postgres` container.
    Tracks applied migrations in `public.schema_migrations` so re-runs are idempotent.
.EXAMPLE
    .\database\scripts\migrate.ps1 -Seed -RunTests
#>

[CmdletBinding()]
param(l
    [switch]$Seed,
    [switch]$RunTests,
    [string]$DatabaseUrl = $env:DATABASE_URL,
    [string]$ContainerName = "travel_web_postgres",
    [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "travel_admin" }),
    [string]$PostgresDb = $(if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "travel_web_dev" })
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$MigrationsDir = Join-Path $RepoRoot "database\migrations"
$SeedsDir = Join-Path $RepoRoot "database\seeds"
$TestsDir = Join-Path $RepoRoot "database\tests"

$UseLocalPsql = [bool](Get-Command psql -ErrorAction SilentlyContinue) -and [bool]$DatabaseUrl

function Invoke-SqlFile {
    param([string]$FilePath)
    $FileName = Split-Path $FilePath -Leaf
    if ($UseLocalPsql) {
        & psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $FilePath
    } else {
        Get-Content -Raw -Path $FilePath | & docker exec -i $ContainerName psql -U $PostgresUser -d $PostgresDb -v ON_ERROR_STOP=1
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Failed executing $FileName (exit code $LASTEXITCODE)"
    }
}

function Invoke-SqlQuery {
    param([string]$Sql)
    if ($UseLocalPsql) {
        return (& psql $DatabaseUrl -t -A -v ON_ERROR_STOP=1 -c $Sql)
    } else {
        return (& docker exec $ContainerName psql -U $PostgresUser -d $PostgresDb -t -A -v ON_ERROR_STOP=1 -c $Sql)
    }
}

Write-Host "==> Applying ordered migrations from $MigrationsDir" -ForegroundColor Cyan
$MigrationFiles = Get-ChildItem -Path $MigrationsDir -Filter "*.sql" | Sort-Object Name

foreach ($File in $MigrationFiles) {
    $Version = $File.BaseName
    $AlreadyApplied = $null

    if ($File.Name -ne "0001_extensions_and_types.sql") {
        try {
            $AlreadyApplied = Invoke-SqlQuery -Sql "SELECT 1 FROM public.schema_migrations WHERE version = '$Version';"
        } catch {
            $AlreadyApplied = $null
        }
    }

    if ($AlreadyApplied -eq "1") {
        Write-Host "  [SKIP] $($File.Name) (already applied)" -ForegroundColor DarkGray
        continue
    }

    Write-Host "  [APPLY] $($File.Name)" -ForegroundColor Green
    Invoke-SqlFile -FilePath $File.FullName
    $Hash = (Get-FileHash -Path $File.FullName -Algorithm SHA256).Hash
    $null = Invoke-SqlQuery -Sql "INSERT INTO public.schema_migrations (version, checksum) VALUES ('$Version', '$Hash') ON CONFLICT (version) DO NOTHING;"
}

if ($Seed) {
    Write-Host "`n==> Applying seed data from $SeedsDir" -ForegroundColor Cyan
    $SeedFiles = Get-ChildItem -Path $SeedsDir -Filter "*.sql" | Sort-Object Name
    foreach ($File in $SeedFiles) {
        Write-Host "  [SEED] $($File.Name)" -ForegroundColor Green
        Invoke-SqlFile -FilePath $File.FullName
    }
}

if ($RunTests) {
    Write-Host "`n==> Running database constraint & workflow tests from $TestsDir" -ForegroundColor Cyan
    $TestFiles = Get-ChildItem -Path $TestsDir -Filter "*.sql" | Sort-Object Name
    foreach ($File in $TestFiles) {
        Write-Host "  [TEST] $($File.Name)" -ForegroundColor Yellow
        Invoke-SqlFile -FilePath $File.FullName
    }
}

Write-Host "`nDone." -ForegroundColor Cyan
