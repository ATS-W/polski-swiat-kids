[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$StateRoot = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$DataDir = Join-Path $StateRoot 'data'
$Database = Join-Path $DataDir 'progress.sqlite'
$BackupDir = Join-Path $DataDir 'backups'
$OwnerCode = Join-Path $DataDir 'owner-setup-code.txt'
$LockFile = Join-Path $StateRoot 'update.lock'
$ApiUrl = 'http://127.0.0.1:8789'
$ServerScript = Join-Path $ProjectRoot 'local-data\server.mjs'
$StartScript = Join-Path $ProjectRoot 'tools\Start-DataServer.ps1'
$lock = $null

function Write-Status([string]$Message) {
    Write-Host ('[{0}] {1}' -f (Get-Date -Format 'HH:mm:ss'), $Message)
}

function Get-DataServerProcesses {
    @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
        Where-Object { $_.CommandLine -match 'local-data[\\/]+server\.mjs' })
}

if (-not $env:LOCALAPPDATA) { throw 'LOCALAPPDATA is not available for this Windows account.' }
if (-not (Test-Path -LiteralPath $ServerScript)) { throw 'Run this script from the installed project; local-data/server.mjs was not found.' }
if (-not (Test-Path -LiteralPath $StartScript)) { throw 'tools/Start-DataServer.ps1 was not found.' }
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw 'Node.js 22.13 or newer is required.' }

$confirmation = Read-Host 'This permanently deletes all parent accounts, child profiles, progress, sessions, invitations and existing SQLite backups. Type RESET ALL LOCAL DATA to continue'
if ($confirmation -cne 'RESET ALL LOCAL DATA') {
    Write-Status 'Confirmation did not match. No data was changed.'
    exit 2
}

try {
    New-Item -ItemType Directory -Force -Path $StateRoot | Out-Null
    $lock = [System.IO.File]::Open($LockFile, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
} catch {
    throw 'Could not acquire the update lock. An update or another maintenance operation may be running. No data was changed.'
}

try {
    $secret = $env:PSK_DATA_PROXY_SECRET
    if ([string]::IsNullOrWhiteSpace($secret)) { $secret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'User') }
    if ([string]::IsNullOrWhiteSpace($secret)) { $secret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'Machine') }
    if ([string]::IsNullOrWhiteSpace($secret)) { throw 'PSK_DATA_PROXY_SECRET is not configured. No data was changed.' }

    $processes = @(Get-DataServerProcesses)
    $apiHealthy = $false
    try {
        $healthBeforeReset = Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 3
        $apiHealthy = $healthBeforeReset.ok -and $healthBeforeReset.database -eq 'sqlite'
    } catch { }

    if ($apiHealthy) {
        Write-Status 'Requesting the data server to stop cleanly.'
        $shutdown = Invoke-RestMethod -Method Post -Uri "$ApiUrl/admin/shutdown" -Headers @{ 'X-Data-Proxy-Secret' = $secret } -TimeoutSec 30
        if (-not $shutdown.ok -or $shutdown.backupIntegrity -ne 'ok') {
            throw 'The server did not confirm a verified shutdown backup. No database files were removed.'
        }

        $deadline = (Get-Date).AddSeconds(30)
        do {
            $remainingProcesses = @(Get-DataServerProcesses)
            $stillHealthy = $false
            try {
                $healthAfterShutdown = Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 2
                $stillHealthy = $healthAfterShutdown.ok
            } catch { }
            if ($remainingProcesses.Count -eq 0 -and -not $stillHealthy) { break }
            Start-Sleep -Milliseconds 500
        } while ((Get-Date) -lt $deadline)
        $remainingProcesses = @(Get-DataServerProcesses)
        try { $stillHealthy = [bool](Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 2).ok } catch { $stillHealthy = $false }
        if ($remainingProcesses.Count -gt 0 -or $stillHealthy) {
            throw 'The data server did not stop. No database files were removed.'
        }
    } elseif ($processes.Count -gt 0) {
        throw 'A data-server process exists but its health endpoint is unavailable. Refusing to touch an open SQLite database.'
    }

    Write-Status 'Removing the SQLite database, SQLite sidecar files, old owner setup code and all existing backup contents.'
    foreach ($path in @(
        $Database,
        "$Database-wal",
        "$Database-shm",
        "$Database-journal",
        $OwnerCode
    )) {
        if (Test-Path -LiteralPath $path) {
            Remove-Item -LiteralPath $path -Force
        }
    }
    if (Test-Path -LiteralPath $BackupDir) {
        Get-ChildItem -LiteralPath $BackupDir -Force | Remove-Item -Recurse -Force
    } else {
        New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
    }

    if ((Test-Path -LiteralPath $Database) -or (Test-Path -LiteralPath $OwnerCode)) {
        throw 'A database or old bootstrap-code file remains after cleanup. The service was not restarted.'
    }
    if (@(Get-ChildItem -LiteralPath $BackupDir -Force).Count -ne 0) {
        throw 'The old backup directory is not empty. The service was not restarted.'
    }

    Write-Status 'Starting a new empty SQLite database and generating a fresh local first-owner code.'
    & $StartScript -SkipUpdateLock
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "Data server startup failed with exit code $LASTEXITCODE." }

    $health = Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 10
    if (-not $health.ok -or $health.database -ne 'sqlite' -or -not $health.proxyAuthConfigured) {
        throw 'The restarted data API did not pass its health check.'
    }
    if (-not (Test-Path -LiteralPath $OwnerCode)) {
        throw 'The new first-owner setup code was not generated. Keep the data server stopped and investigate before registration.'
    }
    $newCode = (Get-Content -LiteralPath $OwnerCode -Raw).Trim()
    if ($newCode.Length -lt 40) {
        throw 'The newly generated first-owner setup code is invalid.'
    }

    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $env:PSK_DATA_DIR = $DataDir
    $verifyScript = @'
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
const db = new DatabaseSync(join(process.env.PSK_DATA_DIR, 'progress.sqlite'), { readOnly: true });
try {
  const tables = ['parents','sessions','children','leo_sessions','child_guardians','invitations','progress','sync_operations'];
  const counts = Object.fromEntries(tables.map(name => [name, db.prepare('SELECT COUNT(*) AS n FROM ' + name).get().n]));
  const bootstrap = db.prepare('SELECT COUNT(*) AS n FROM owner_bootstrap WHERE id=1 AND consumed_at IS NULL').get().n;
  console.log(JSON.stringify({ counts, freshOwnerBootstrap: bootstrap }));
} finally { db.close(); }
'@
    $verification = (& $node --input-type=module -e $verifyScript | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'SQLite post-reset verification failed.' }
    $state = $verification | ConvertFrom-Json
    foreach ($property in $state.counts.PSObject.Properties) {
        if ([int]$property.Value -ne 0) { throw "Post-reset verification found records in table '$($property.Name)'." }
    }
    if ([int]$state.freshOwnerBootstrap -ne 1) {
        throw 'Post-reset verification did not find exactly one unused first-owner bootstrap record.'
    }

    $freshBackups = @(Get-ChildItem -LiteralPath $BackupDir -File -Filter 'progress-*.sqlite')
    if ($freshBackups.Count -lt 1) {
        throw 'The clean database did not produce its new integrity-checked startup backup.'
    }

    Write-Status 'RESET VERIFIED: all account, child, progress, session, invitation and sync tables are empty.'
    Write-Status 'A new unused first-owner setup code exists locally; its value was not displayed or logged.'
    Write-Status "The old backups were deleted. The server has created $($freshBackups.Count) fresh backup file(s) for the new empty database."
    Write-Status "Local setup-code file: $OwnerCode"
    Write-Status 'The data API is running on 127.0.0.1:8789.'
} finally {
    if ($lock) { $lock.Dispose() }
}
