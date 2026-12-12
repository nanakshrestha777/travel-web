<#
.SYNOPSIS
    Creates a timestamped PostgreSQL custom-format backup (.dump).
.DESCRIPTION
    Follows PDF 1 Section 11 backup requirements. Stores dumps in database/backups/
    (gitignored). Pair with restore-test.ps1 to verify restoration regularly.
#>

[CmdletBinding()]
param(
    [string]$ContainerName = "travel_web_postgres",
    [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "travel_admin" }),
    [string]$PostgresDb = $(if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "travel_web_dev" })
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$BackupDir = Join-Path $RepoRoot "database\backups"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$BackupFile = "travel_web_${Timestamp}.dump"
$HostBackupPath = Join-Path $BackupDir $BackupFile

Write-Host "==> Creating PostgreSQL backup: $HostBackupPath" -ForegroundColor Cyan
& docker exec $ContainerName pg_dump -U $PostgresUser -d $PostgresDb -Fc -f "/backups/$BackupFile"
if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed with exit code $LASTEXITCODE"
}

Write-Host "Backup created successfully: $HostBackupPath" -ForegroundColor Green
