<#
.SYNOPSIS
    Verifies a PostgreSQL backup by restoring it into an isolated temporary database.
.DESCRIPTION
    Implements PDF 1 Quality Gate: "Data backups must be tested by restoring a copy
    into a safe environment, not just by checking backup toggles."
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFileName,
    [string]$ContainerName = "travel_web_postgres",
    [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "travel_admin" }),
    [string]$VerifyDb = "travel_web_restore_verify"
)

$ErrorActionPreference = "Stop"

Write-Host "==> Recreating isolated verification database '$VerifyDb'" -ForegroundColor Cyan
& docker exec $ContainerName psql -U $PostgresUser -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $VerifyDb; CREATE DATABASE $VerifyDb;"
if ($LASTEXITCODE -ne 0) { throw "Failed creating verification DB." }

try {
    Write-Host "==> Restoring /backups/$BackupFileName into '$VerifyDb'" -ForegroundColor Cyan
    & docker exec $ContainerName pg_restore -U $PostgresUser -d $VerifyDb --no-owner --exit-on-error "/backups/$BackupFileName"
    if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE" }

    Write-Host "==> Verifying restored row counts" -ForegroundColor Cyan
    & docker exec $ContainerName psql -U $PostgresUser -d $VerifyDb -v ON_ERROR_STOP=1 -c "
        SELECT
            (SELECT COUNT(*) FROM public.destinations) AS destinations,
            (SELECT COUNT(*) FROM public.suppliers) AS suppliers,
            (SELECT COUNT(*) FROM public.trip_enquiries) AS enquiries,
            (SELECT COUNT(*) FROM public.proposals) AS proposals,
            (SELECT COUNT(*) FROM public.bookings) AS bookings;
    "
    Write-Host "Restore verification PASSED." -ForegroundColor Green
}
finally {
    Write-Host "==> Cleaning up temporary database '$VerifyDb'" -ForegroundColor DarkGray
    & docker exec $ContainerName psql -U $PostgresUser -d postgres -c "DROP DATABASE IF EXISTS $VerifyDb;" | Out-Null
}
