[CmdletBinding()]
param([switch]$Scheduled)

$ErrorActionPreference = 'Stop'
$RepoUrl = 'https://github.com/ATS-W/polski-swiat-kids'
$Branch = 'main'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$LogFile = Join-Path $StateDir 'auto-update.log'
$LockFile = Join-Path $StateDir 'update.lock'
$BackupDir = Join-Path $StateDir 'backups'
$ApiUrl = 'http://127.0.0.1:8788'

New-Item -ItemType Directory -Force -Path $StateDir, $BackupDir | Out-Null

function Write-Log([string]$Message) {
    $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
}



$telegramHelper = Join-Path $PSScriptRoot 'Telegram-Notifications.ps1'
if (Test-Path -LiteralPath $telegramHelper) { . $telegramHelper }

function Invoke-Git([string[]]$GitArgs) {
    & git @GitArgs
    if ($LASTEXITCODE -ne 0) {
        throw ('git {0} failed with exit code {1}' -f ($GitArgs -join ' '), $LASTEXITCODE)
    }
}

function Get-LeoApiProcesses {
    @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
        Where-Object { $_.CommandLine -match 'local-ai[\\/]+server\.mjs' })
}

function Stop-LeoApi {
    foreach ($process in (Get-LeoApiProcesses)) {
        Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 2
}

function Get-PublicPreviewProcesses {
    $listenerIds = @(
        Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty OwningProcess -Unique
    )
    if ($listenerIds.Count -eq 0) { return @() }

    @(
        Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
            Where-Object {
                ($listenerIds -contains $_.ProcessId) -and
                ($_.CommandLine -match 'vite[\\/]+bin[\\/]+vite\.js.*\bpreview\b')
            }
    )
}

function Stop-PublicPreview {
    foreach ($process in @(Get-PublicPreviewProcesses)) {
        Write-Log "Stopping Vite Preview process $($process.ProcessId) on port 4173."
        Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
    }
    for ($i = 0; $i -lt 15; $i++) {
        if (@(Get-PublicPreviewProcesses).Count -eq 0) { return }
        Start-Sleep -Seconds 1
    }
    throw 'Vite Preview did not stop; refusing to run npm ci while files may be locked.'
}

function Start-PublicWebsite {
    $node = 'C:\Program Files\nodejs\node.exe'
    if (-not (Test-Path -LiteralPath $node)) {
        throw 'Node.js executable was not found.'
    }

    if ((Get-PublicPreviewProcesses).Count -eq 0) {
        Start-Process -FilePath $node `
            -WorkingDirectory $ProjectRoot `
            -WindowStyle Hidden `
            -ArgumentList @(
                (Join-Path $ProjectRoot 'node_modules\vite\bin\vite.js'),
                'preview', '--host', '127.0.0.1',
                '--port', '4173', '--strictPort'
            ) `
            -RedirectStandardOutput (Join-Path $StateDir 'site.log') `
            -RedirectStandardError (Join-Path $StateDir 'site-error.log')
    }

    for ($i = 0; $i -lt 40; $i++) {
        try {
            $response = Invoke-WebRequest 'http://127.0.0.1:4173/polski-swiat-kids/' -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -eq 200) { return }
        } catch {}
        Start-Sleep -Seconds 2
    }

    throw 'Public website did not become available after restart.'
}
function Start-LeoApi {
    $secret = $env:AI_PROXY_SECRET
    if ([string]::IsNullOrWhiteSpace($secret)) {
        $secret = [Environment]::GetEnvironmentVariable('AI_PROXY_SECRET', 'User')
    }
    if ([string]::IsNullOrWhiteSpace($secret)) {
        $secret = [Environment]::GetEnvironmentVariable('AI_PROXY_SECRET', 'Machine')
    }
    if ([string]::IsNullOrWhiteSpace($secret)) {
        throw 'AI_PROXY_SECRET is not available in the scheduled task environment. Set it as a persistent Windows user environment variable before enabling automatic API restarts.'
    }

    $env:AI_PROXY_SECRET = $secret
    if ([string]::IsNullOrWhiteSpace($env:OLLAMA_MODEL)) {
        $savedModel = [Environment]::GetEnvironmentVariable('OLLAMA_MODEL', 'User')
        if ([string]::IsNullOrWhiteSpace($savedModel)) { $savedModel = 'qwen2.5:3b' }
        $env:OLLAMA_MODEL = $savedModel
    }
    if ([string]::IsNullOrWhiteSpace($env:ALLOWED_ORIGINS)) {
        $env:ALLOWED_ORIGINS = 'http://localhost:5173,https://ats-w.github.io'
    }

    $node = (Get-Command node.exe -ErrorAction Stop).Source
    Start-Process -FilePath $node -ArgumentList @('local-ai/server.mjs') -WorkingDirectory $ProjectRoot -WindowStyle Hidden | Out-Null

    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 2
        try {
            $health = Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 3
            if ($health.ok -and $health.modelConfigured -and $health.ollamaAvailable -and $health.proxyAuthConfigured) {
                return
            }
        } catch { }
    }
    throw 'Leo local API did not pass its health check after restart.'
}

$lock = $null
$apiWasRunning = $false
$oldSha = $null
$updated = $false
$rollbackOutcome = 'not-attempted'
$rollbackDetails = ''

try {
    $lock = [System.IO.File]::Open($LockFile, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
} catch {
    exit 0
}

try {
    Set-Location $ProjectRoot

    if (-not (Test-Path (Join-Path $ProjectRoot '.git'))) { throw 'This folder is not a Git working copy.' }
    if (-not (Test-Path (Join-Path $ProjectRoot 'package-lock.json'))) { throw 'package-lock.json is missing; refusing an automatic dependency update.' }
    if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) { throw 'Git is not installed or not available in PATH.' }
    if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'npm is not installed or not available in PATH.' }

    $remote = (& git remote get-url origin).Trim()
    if ($LASTEXITCODE -ne 0 -or $remote -notmatch '^(https://github\.com/ATS-W/polski-swiat-kids(\.git)?|git@github\.com:ATS-W/polski-swiat-kids(\.git)?)$') {
        throw 'The origin remote does not match the expected ATS-W/polski-swiat-kids repository.'
    }

    $branchName = (& git branch --show-current).Trim()
    if ($branchName -ne $Branch) { throw "Expected local branch '$Branch'; found '$branchName'. No files were changed." }

    $dirty = @(& git status --porcelain --untracked-files=all)
    if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the working tree.' }
    if ($dirty.Count -gt 0) { throw 'Local changes or untracked files were found. Automatic update skipped to protect your work.' }

    $apiWasRunning = (Get-LeoApiProcesses).Count -gt 0
    if ($apiWasRunning) {
        $persistentSecret = [Environment]::GetEnvironmentVariable('AI_PROXY_SECRET', 'User')
        if ([string]::IsNullOrWhiteSpace($persistentSecret)) {
            $persistentSecret = [Environment]::GetEnvironmentVariable('AI_PROXY_SECRET', 'Machine')
        }
        if ([string]::IsNullOrWhiteSpace($persistentSecret) -and [string]::IsNullOrWhiteSpace($env:AI_PROXY_SECRET)) {
            throw 'AI_PROXY_SECRET is not available persistently. The update was stopped before changing files so the running API cannot be left offline.'
        }
    }

    Write-Log 'Checking GitHub main for updates.'
    Invoke-Git @('fetch', '--prune', 'origin')

    # Refresh this updater from trusted origin/main before running update logic.
    # Fetching does not replace the PowerShell script already executing.
    $remoteUpdaterContent = (& git show ("origin/" + $Branch + ":tools/Update-PolskiSwiat.ps1") | Out-String)
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the trusted updater from origin/main.' }
    $localUpdaterContent = Get-Content -LiteralPath $PSCommandPath -Raw
    $normalizeLines = { param([string]$Text) [regex]::Replace($Text, '\r\n?', "`n").TrimEnd() }
    if ((& $normalizeLines $localUpdaterContent) -ne (& $normalizeLines $remoteUpdaterContent)) {
        $temporaryUpdater = "$PSCommandPath.new"
        Set-Content -LiteralPath $temporaryUpdater -Value $remoteUpdaterContent -Encoding UTF8
        Move-Item -LiteralPath $temporaryUpdater -Destination $PSCommandPath -Force
        $lock.Dispose()
        $lock = $null
        $restartArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath)
        if ($Scheduled) { $restartArgs += '-Scheduled' }
        & (Join-Path $PSHOME 'powershell.exe') @restartArgs
        exit $LASTEXITCODE
    }

    $oldSha = (& git rev-parse HEAD).Trim()
    $newSha = (& git rev-parse "origin/$Branch").Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the Git commit IDs.' }

    if ($oldSha -eq $newSha) {
        Write-Log 'Already up to date.'
        $noUpdateDateFile = Join-Path $StateDir 'telegram-no-updates-last-date.txt'
        $today = Get-Date -Format 'yyyy-MM-dd'
        $lastNotice = if (Test-Path -LiteralPath $noUpdateDateFile) { (Get-Content -LiteralPath $noUpdateDateFile -Raw).Trim() } else { '' }
        if ($lastNotice -ne $today -and (Get-Command Send-TelegramNotification -ErrorAction SilentlyContinue)) {
            if (Send-TelegramNotification ("Polski Swiat Kids: no new updates are available. Last check: {0}." -f (Get-Date -Format 'yyyy-MM-dd HH:mm'))) {
                Set-Content -LiteralPath $noUpdateDateFile -Value $today -Encoding UTF8
            }
        }
        exit 0
    }

    & git merge-base --is-ancestor $oldSha $newSha
    if ($LASTEXITCODE -ne 0) { throw 'Remote main is not a fast-forward of this local checkout. No update was applied.' }

    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $bundle = Join-Path $BackupDir "polski-swiat-$stamp.bundle"
    Invoke-Git @('bundle', 'create', $bundle, 'HEAD')

    if ($apiWasRunning) { Stop-LeoApi }
    $previewWasRunning = (Get-PublicPreviewProcesses).Count -gt 0

    try {
        if ($previewWasRunning) {
            Write-Log 'Stopping public Vite preview before dependency installation.'
            Stop-PublicPreview
        }

        Invoke-Git @('merge', '--ff-only', "origin/$Branch")
        & npm.cmd ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }

        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'The production build failed.' }

        if ($apiWasRunning) { Start-LeoApi }
        if ($previewWasRunning) {
            Start-PublicWebsite
            Write-Log 'Public website restarted after update.'
        }
        $updated = $true
        Write-Log "Update successful: $oldSha -> $newSha"
        if (Get-Command Send-TelegramNotification -ErrorAction SilentlyContinue) {
            [void](Send-TelegramNotification ("Polski Swiat Kids: update installed successfully.`n{0} -> {1}`nProduction build passed." -f $oldSha.Substring(0,7), $newSha.Substring(0,7)))
        }
    } catch {
        $failure = $_.Exception.Message
        $rollbackOutcome = 'in-progress'
        $rollbackIssues = @()
        Write-Log "Update failed; rolling back: $failure"

        if ($apiWasRunning) {
            try { Stop-LeoApi } catch {
                $rollbackIssues += "Stopping Leo API failed: $($_.Exception.Message)"
                Write-Log "ROLLBACK ERROR: $($rollbackIssues[-1])"
            }
        }

        $gitRestored = $false
        try {
            Invoke-Git @('reset', '--hard', $oldSha)
            $gitRestored = $true
            Write-Log "Rollback source restored to $oldSha."
        } catch {
            $rollbackIssues += "Git source restore failed: $($_.Exception.Message)"
            Write-Log "ROLLBACK ERROR: $($rollbackIssues[-1])"
        }

        if ($gitRestored) {
            try {
                & npm.cmd ci --ignore-scripts
                if ($LASTEXITCODE -ne 0) { throw "npm ci failed with exit code $LASTEXITCODE." }

                & npm.cmd run build
                if ($LASTEXITCODE -ne 0) { throw "Production build failed with exit code $LASTEXITCODE." }
                Write-Log 'Rollback dependency installation and production build passed.'
            } catch {
                $rollbackIssues += "Dependency restore/build failed: $($_.Exception.Message)"
                Write-Log "ROLLBACK ERROR: $($rollbackIssues[-1])"
            }
        } else {
            Write-Log 'ROLLBACK WARNING: dependency restore skipped because the previous Git revision was not restored.'
        }

        if ($apiWasRunning) {
            try {
                Start-LeoApi
                Write-Log 'Leo API restarted after rollback.'
            } catch {
                $rollbackIssues += "Leo API restart failed: $($_.Exception.Message)"
                Write-Log "ROLLBACK ERROR: $($rollbackIssues[-1])"
            }
        }

        if ($previewWasRunning) {
            try {
                Start-PublicWebsite
                Write-Log 'Public website restarted after rollback.'
            } catch {
                $rollbackIssues += "Public website restart failed: $($_.Exception.Message)"
                Write-Log "ROLLBACK ERROR: $($rollbackIssues[-1])"
            }
        }

        if ($gitRestored -and $rollbackIssues.Count -eq 0) {
            $rollbackOutcome = 'verified'
            $rollbackDetails = "Previous revision restored; dependency install, production build, and required service checks passed."
            Write-Log 'ROLLBACK VERIFIED: previous revision restored and required recovery checks passed.'
        } else {
            $rollbackOutcome = 'failed'
            $rollbackDetails = ($rollbackIssues -join ' | ')
            if ([string]::IsNullOrWhiteSpace($rollbackDetails)) {
                $rollbackDetails = 'One or more rollback stages could not be verified.'
            }
            Write-Log "ROLLBACK INCOMPLETE: $rollbackDetails"
        }

        throw $failure
    }

    Get-ChildItem -LiteralPath $BackupDir -Filter '*.bundle' -File |
        Sort-Object LastWriteTime -Descending |
        Select-Object -Skip 5 |
        Remove-Item -Force -ErrorAction SilentlyContinue

    if ($updated) { Write-Log 'Update process completed.' }
} catch {
    Write-Log "ERROR: $($_.Exception.Message)"
    if (Get-Command Send-TelegramNotification -ErrorAction SilentlyContinue) {
        if ($rollbackOutcome -eq 'verified') {
            $notice = 'Polski Swiat Kids: automatic update failed, but rollback was verified. The previous revision was restored and recovery checks passed.'
        } elseif ($rollbackOutcome -eq 'failed') {
            $notice = 'Polski Swiat Kids: automatic update failed and rollback is INCOMPLETE. The previous revision or service recovery could not be fully verified. Check auto-update.log on the Windows computer.'
        } elseif ($rollbackOutcome -eq 'in-progress') {
            $notice = 'Polski Swiat Kids: automatic update failed; rollback status is uncertain. Check auto-update.log on the Windows computer.'
        } else {
            $notice = 'Polski Swiat Kids: automatic update failed before rollback started. Check auto-update.log on the Windows computer.'
        }
        [void](Send-TelegramNotification $notice)
    }
    if (-not $Scheduled) { Write-Error $_ }
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}