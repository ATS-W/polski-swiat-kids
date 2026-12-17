[CmdletBinding()]
param([switch]$SkipUpdateLock)

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ServerScript = Join-Path $ProjectRoot 'local-data\server.mjs'
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$LogFile = Join-Path $StateDir 'data-server.log'
$LockFile = Join-Path $StateDir 'update.lock'
$StampFile = Join-Path $StateDir 'data-server-source-stamp.txt'
$ApiUrl = 'http://127.0.0.1:8789'
$lock = $null

New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogFile -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message) -Encoding UTF8
}

function Get-DataServerProcesses {
    @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
        Where-Object { $_.CommandLine -match 'local-data[\\/]+server\.mjs' })
}

function Stop-DataServer {
    $processes = @(Get-DataServerProcesses)
    if ($processes.Count -eq 0) { return }

    Write-Log 'Requesting a backup-verified graceful shutdown of the SQLite data API.'
    $shutdown = Invoke-RestMethod -Method Post -Uri "$ApiUrl/admin/shutdown" -Headers @{ 'X-Data-Proxy-Secret' = $secret } -TimeoutSec 30
    if (-not $shutdown.ok -or $shutdown.backupIntegrity -ne 'ok') {
        throw 'Data API did not confirm a verified backup; refusing to terminate the process.'
    }

    $deadline = (Get-Date).AddSeconds(20)
    do {
        if (@(Get-DataServerProcesses).Count -eq 0) {
            Write-Log 'Data API stopped after creating and verifying a SQLite backup.'
            return
        }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    throw 'Data API did not complete its graceful shutdown within 20 seconds; the process was left running.'
}

try {
    if (-not $SkipUpdateLock) {
        try {
            $lock = [System.IO.File]::Open($LockFile, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
        } catch {
            Write-Log 'A repository update is in progress; data API lifecycle check deferred.'
            return
        }
    }

    if (-not (Test-Path -LiteralPath $ServerScript)) { throw 'local-data/server.mjs was not found.' }
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $nodeVersionText = (& $node --version).Trim()
    try { $nodeVersion = [version]($nodeVersionText.TrimStart('v')) } catch { throw 'Could not determine the installed Node.js version.' }
    if ($nodeVersion -lt [version]'22.13.0') { throw "Node.js 22.13 or newer is required. Installed version: $nodeVersionText" }

    $secret = $env:PSK_DATA_PROXY_SECRET
    if ([string]::IsNullOrWhiteSpace($secret)) { $secret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'User') }
    if ([string]::IsNullOrWhiteSpace($secret)) { $secret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'Machine') }
    if ([string]::IsNullOrWhiteSpace($secret)) { throw 'PSK_DATA_PROXY_SECRET is not configured. Run INSTALL_DATA_SERVER.ps1.' }

    $env:PSK_DATA_PROXY_SECRET = $secret
    $env:DATA_PORT = '8789'
    $env:PSK_DATA_DIR = Join-Path $StateDir 'data'

    $sourceStamp = (Get-Item -LiteralPath $ServerScript).LastWriteTimeUtc.Ticks.ToString()
    $sha256 = [System.Security.Cryptography.SHA256]::Create()
    try { $secretStamp = [BitConverter]::ToString($sha256.ComputeHash([Text.Encoding]::UTF8.GetBytes($secret))).Replace('-', '').ToLowerInvariant() } finally { $sha256.Dispose() }
    $expectedStamp = $sourceStamp + ':' + $secretStamp
    $savedStamp = if (Test-Path -LiteralPath $StampFile) { (Get-Content -LiteralPath $StampFile -Raw).Trim() } else { '' }
    $processes = @(Get-DataServerProcesses)

    if ($processes.Count -gt 0) {
        $healthy = $false
        try {
            $health = Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 3
            $healthy = $health.ok -and $health.database -eq 'sqlite' -and $health.proxyAuthConfigured
        } catch { }

        if ($savedStamp -eq $expectedStamp -and $healthy) {
            return
        }

        Stop-DataServer
    }

    $stdout = Join-Path $StateDir 'data-server.stdout.log'
    $stderr = Join-Path $StateDir 'data-server.stderr.log'
    Start-Process -FilePath $node -ArgumentList @('local-data/server.mjs') -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr | Out-Null

    $ready = $false
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        try {
            $health = Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 3
            if ($health.ok -and $health.database -eq 'sqlite' -and $health.proxyAuthConfigured) {
                $ready = $true
                break
            }
        } catch { }
    }
    if (-not $ready) { throw 'Data API did not pass its SQLite/proxy-auth health check after start.' }

    Set-Content -LiteralPath $StampFile -Value $expectedStamp -Encoding ASCII
    Write-Log 'SQLite data API is running and passed its loopback health check.'
} catch {
    Write-Log "ERROR: $($_.Exception.Message)"
    throw $_
} finally {
    if ($lock) { $lock.Dispose() }
}
