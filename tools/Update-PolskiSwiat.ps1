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
    $processes = @(Get-LeoApiProcesses)
    foreach ($process in $processes) {
        Write-Log "Stopping Leo API process $($process.ProcessId)."
        Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
    }

    $deadline = (Get-Date).AddSeconds(20)
    do {
        $remaining = @(Get-LeoApiProcesses)
        if ($remaining.Count -eq 0) {
            Write-Log 'Leo API processes have stopped.'
            return
        }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)

    $remainingIds = (@(Get-LeoApiProcesses) | ForEach-Object { $_.ProcessId }) -join ', '
    throw "Leo API did not stop within 20 seconds. Remaining process IDs: $remainingIds"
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

function Get-PublicPreviewProcessTree {
    $roots = @(Get-PublicPreviewProcesses)
    if ($roots.Count -eq 0) { return @() }

    $allProcesses = @(Get-CimInstance Win32_Process)
    $tree = [System.Collections.Generic.List[object]]::new()
    $seen = @{}
    $frontier = @()

    foreach ($root in $roots) {
        $id = [int]$root.ProcessId
        if (-not $seen.ContainsKey($id)) {
            $seen[$id] = 0
            $tree.Add([pscustomobject]@{ ProcessId = $id; Name = $root.Name; Depth = 0 })
            $frontier += $id
        }
    }

    while ($frontier.Count -gt 0) {
        $nextFrontier = @()
        foreach ($parentId in $frontier) {
            $parentDepth = [int]$seen[$parentId]
            foreach ($child in @($allProcesses | Where-Object {
                ([int]$_.ParentProcessId -eq $parentId) -and
                (-not $seen.ContainsKey([int]$_.ProcessId))
            })) {
                $childId = [int]$child.ProcessId
                $seen[$childId] = $parentDepth + 1
                $tree.Add([pscustomobject]@{
                    ProcessId = $childId
                    Name = $child.Name
                    Depth = $parentDepth + 1
                })
                $nextFrontier += $childId
            }
        }
        $frontier = @($nextFrontier)
    }

    return @($tree | Sort-Object Depth -Descending)
}

function Stop-PublicPreview {
    # Capture the complete process tree before stopping the listener. Once the
    # Vite parent exits, its descendants may no longer be discoverable by port.
    $processTree = @(Get-PublicPreviewProcessTree)
    if ($processTree.Count -eq 0) { return }

    $trackedIds = @($processTree | ForEach-Object { [int]$_.ProcessId } | Select-Object -Unique)
    foreach ($process in $processTree) {
        $stillRunning = @(Get-CimInstance Win32_Process | Where-Object {
            [int]$_.ProcessId -eq [int]$process.ProcessId
        }).Count -gt 0
        if ($stillRunning) {
            Write-Log "Stopping Vite Preview process-tree member $($process.Name) ($($process.ProcessId), depth $($process.Depth))."
            Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
        }
    }

    # Verify every captured PID, including esbuild descendants, rather than
    # merely checking whether the Vite listener on port 4173 has disappeared.
    for ($i = 0; $i -lt 30; $i++) {
        $remaining = @(
            Get-CimInstance Win32_Process |
                Where-Object { $trackedIds -contains [int]$_.ProcessId }
        )
        if ($remaining.Count -eq 0) {
            Write-Log 'Vite Preview process tree, including child processes, has stopped.'
            return
        }
        Start-Sleep -Seconds 1
    }

    $remainingIds = @(
        Get-CimInstance Win32_Process |
            Where-Object { $trackedIds -contains [int]$_.ProcessId } |
            ForEach-Object { "$($_.Name):$($_.ProcessId)" }
    ) -join ', '
    throw "Vite Preview process tree did not stop; refusing to run npm ci while files may be locked. Remaining processes: $remainingIds"
}

function Start-PublicWebsite {
    $node = 'C:\Program Files\nodejs\node.exe'
    if (-not (Test-Path -LiteralPath $node)) {
        throw 'Node.js executable was not found.'
    }

    $indexPath = Join-Path $ProjectRoot 'dist\index.html'
    if (-not (Test-Path -LiteralPath $indexPath)) {
        throw 'The production build index.html is missing; refusing to report the website as recovered.'
    }

    $indexHtml = Get-Content -LiteralPath $indexPath -Raw
    $assetMatches = [regex]::Matches($indexHtml, '(?:src|href)=["'']([^"'']+\.(?:js|css))["'']')
    if ($assetMatches.Count -eq 0) {
        throw 'The production index does not reference a JavaScript or CSS build asset.'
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
            if ($response.StatusCode -eq 200) {
                foreach ($match in $assetMatches) {
                    $assetPath = $match.Groups[1].Value
                    if ($assetPath.StartsWith('/')) {
                        $assetUrl = 'http://127.0.0.1:4173' + $assetPath
                    } else {
                        $assetUrl = 'http://127.0.0.1:4173/polski-swiat-kids/' + $assetPath
                    }
                    $assetResponse = Invoke-WebRequest -Uri $assetUrl -UseBasicParsing -TimeoutSec 5
                    if ($assetResponse.StatusCode -ne 200) {
                        throw "Production asset failed its HTTP check: $assetPath"
                    }
                }
                Write-Log 'Public website index and referenced production assets passed HTTP checks.'
                return
            }
        } catch {
            if ($i -eq 39) { throw }
        }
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
    $dataProxySecret = $env:PSK_DATA_PROXY_SECRET
    if ([string]::IsNullOrWhiteSpace($dataProxySecret)) { $dataProxySecret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'User') }
    if ([string]::IsNullOrWhiteSpace($dataProxySecret)) { $dataProxySecret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'Machine') }
    if (-not [string]::IsNullOrWhiteSpace($dataProxySecret)) { $env:PSK_DATA_PROXY_SECRET = $dataProxySecret }
    if ([string]::IsNullOrWhiteSpace($env:OLLAMA_MODEL)) {
        $savedModel = [Environment]::GetEnvironmentVariable('OLLAMA_MODEL', 'User')
        if ([string]::IsNullOrWhiteSpace($savedModel)) { $savedModel = 'qwen2.5:3b' }
        $env:OLLAMA_MODEL = $savedModel
    }
    if ([string]::IsNullOrWhiteSpace($env:ALLOWED_ORIGINS)) {
        $env:ALLOWED_ORIGINS = 'http://localhost:5173,https://ats-w.github.io'
    }

    if ((Get-LeoApiProcesses).Count -eq 0) {
        $node = (Get-Command node.exe -ErrorAction Stop).Source
        Start-Process -FilePath $node -ArgumentList @('local-ai/server.mjs') -WorkingDirectory $ProjectRoot -WindowStyle Hidden | Out-Null
    } else {
        Write-Log 'Leo API process is already present; checking its health without starting a duplicate.'
    }

    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 2
        try {
            $health = Invoke-RestMethod -Uri "$ApiUrl/health" -TimeoutSec 3
            $dataProxyReady = [string]::IsNullOrWhiteSpace($env:PSK_DATA_PROXY_SECRET) -or $health.dataProxyAuthConfigured
            if ($health.ok -and $health.modelConfigured -and $health.ollamaAvailable -and $health.proxyAuthConfigured -and $dataProxyReady) {
                return
            }
        } catch { }
    }
    throw 'Leo local API did not pass its health check after restart.'
}

function Invoke-UpdateRollback {
    param(
        [Parameter(Mandatory)][string]$OldSha,
        [bool]$MergeAttempted,
        [bool]$DependenciesTouched,
        [bool]$ApiWasRunning,
        [bool]$PreviewWasRunning
    )

    $issues = [System.Collections.Generic.List[string]]::new()
    $apiStopped = $true
    if ($ApiWasRunning) {
        try { Stop-LeoApi } catch {
            $apiStopped = $false
            $issues.Add("Leo API stop before rollback failed: $($_.Exception.Message)")
            Write-Log "ROLLBACK ERROR: $($issues[-1])"
        }
    }

    $previewStopped = $true
    if ($PreviewWasRunning) {
        try { Stop-PublicPreview } catch {
            $previewStopped = $false
            $issues.Add("Public preview stop before rollback failed: $($_.Exception.Message)")
            Write-Log "ROLLBACK ERROR: $($issues[-1])"
        }
    }

    $gitRestored = $false
    try {
        if ($MergeAttempted) {
            Invoke-Git @('reset', '--hard', $OldSha) | Out-Null
        } else {
            Write-Log 'Git merge was not attempted; verifying that the original revision is still checked out.'
        }
        $restoredSha = (& git rev-parse HEAD).Trim()
        if ($LASTEXITCODE -ne 0 -or $restoredSha -ne $OldSha) {
            throw "Git HEAD verification failed; expected $OldSha, found $restoredSha."
        }
        $gitRestored = $true
        Write-Log "Rollback source verified at $OldSha."
    } catch {
        $issues.Add("Git source restore failed: $($_.Exception.Message)")
        Write-Log "ROLLBACK ERROR: $($issues[-1])"
    }

    # A usable build requires both the previous source revision and either
    # untouched dependencies or a successful reinstall/build.
    $buildRestored = $gitRestored -and -not $DependenciesTouched
    if (-not $DependenciesTouched) {
        if ($gitRestored) {
            Write-Log 'Dependency installation was not started; the existing production build remains untouched.'
        }
    } elseif ($gitRestored -and $apiStopped -and $previewStopped) {
        try {
            $ciLog = Join-Path $StateDir 'rollback-npm-ci.log'
            & npm.cmd ci --ignore-scripts *> $ciLog
            if ($LASTEXITCODE -ne 0) { throw "Rollback npm ci failed with exit code $LASTEXITCODE. See $ciLog." }

            $buildLog = Join-Path $StateDir 'rollback-build.log'
            & npm.cmd run build *> $buildLog
            if ($LASTEXITCODE -ne 0) { throw "Rollback production build failed with exit code $LASTEXITCODE. See $buildLog." }
            $buildRestored = $true
            Write-Log 'Rollback dependency installation and production build passed.'
        } catch {
            $issues.Add("Dependency restore/build failed: $($_.Exception.Message)")
            Write-Log "ROLLBACK ERROR: $($issues[-1])"
        }
    } elseif (-not $gitRestored) {
        Write-Log 'ROLLBACK WARNING: dependency restore skipped because the previous Git revision was not restored.'
    } else {
        Write-Log 'ROLLBACK WARNING: dependency restore skipped because one or more services could not be stopped safely.'
    }

    if ($ApiWasRunning) {
        if ($gitRestored -and $buildRestored) {
            try {
                Start-LeoApi
                Write-Log 'Leo API restarted and passed its health check after rollback.'
            } catch {
                $issues.Add("Leo API restart/health check failed: $($_.Exception.Message)")
                Write-Log "ROLLBACK ERROR: $($issues[-1])"
            }
        } else {
            $issues.Add('Leo API restart skipped because the previous source/build were not restored.')
            Write-Log "ROLLBACK ERROR: $($issues[-1])"
        }
    }

    if ($PreviewWasRunning) {
        if ($gitRestored -and $buildRestored) {
            try {
                Start-PublicWebsite
                Write-Log 'Public website restarted and passed index/asset checks after rollback.'
            } catch {
                $issues.Add("Public website restart/asset check failed: $($_.Exception.Message)")
                Write-Log "ROLLBACK ERROR: $($issues[-1])"
            }
        } else {
            $issues.Add('Public website restart skipped because the previous source/build were not restored.')
            Write-Log "ROLLBACK ERROR: $($issues[-1])"
        }
    }

    $outcome = if ($gitRestored -and $buildRestored -and $issues.Count -eq 0) { 'verified' } else { 'failed' }
    if ($outcome -eq 'verified') {
        Write-Log 'ROLLBACK VERIFIED: previous revision, dependency install, production build, and required service checks passed.'
    } else {
        Write-Log ("ROLLBACK INCOMPLETE: " + ($issues -join ' | '))
    }

    return [pscustomobject]@{
        Outcome = $outcome
        Issues = $issues.ToArray()
        GitRestored = $gitRestored
        BuildRestored = $buildRestored
        ApiStopped = $apiStopped
        PreviewStopped = $previewStopped
    }
}

$lock = $null
$apiWasRunning = $false
$previewWasRunning = $false
$oldSha = $null
$updated = $false
$rollbackOutcome = 'not-attempted'
$mergeAttempted = $false
$dependenciesTouched = $false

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
    $nodeVersionText = (& node.exe --version).Trim()
    try { $nodeVersion = [version]($nodeVersionText.TrimStart('v')) } catch { throw 'Could not determine the installed Node.js version.' }
    if ($nodeVersion -lt [version]'22.13.0') { throw "Node.js 22.13 or newer is required for the SQLite data service. Installed version: $nodeVersionText" }

    $remote = (& git remote get-url origin).Trim()
    if ($LASTEXITCODE -ne 0 -or $remote -notmatch '^(https://github\.com/ATS-W/polski-swiat-kids(\.git)?|git@github\.com:ATS-W/polski-swiat-kids(\.git)?)$') {
        throw 'The origin remote does not match the expected ATS-W/polski-swiat-kids repository.'
    }

    $branchName = (& git branch --show-current).Trim()
    if ($branchName -ne $Branch) { throw "Expected local branch '$Branch'; found '$branchName'. No files were changed." }

    Write-Log 'Checking GitHub main for updates.'
    Invoke-Git @('fetch', '--prune', 'origin')

    $remoteUpdaterContent = (& git show ("origin/" + $Branch + ":tools/Update-PolskiSwiat.ps1") | Out-String)
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the trusted updater from origin/main.' }
    $normalizeLines = { param([string]$Text) [regex]::Replace($Text, '\r\n?', "`n").TrimEnd() }
    $updaterRefreshResidue = $false
    $dirty = @(& git status --porcelain --untracked-files=all)
    if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the working tree.' }
    if ($dirty.Count -gt 0) {
        $onlyUpdaterRefresh = $dirty.Count -eq 1 -and $dirty[0] -match '^\s*M\s+tools/Update-PolskiSwiat\.ps1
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

    # Refresh this updater from trusted origin/main before running update logic.
    # Fetching does not replace the PowerShell script already executing.
    $localUpdaterContent = Get-Content -LiteralPath $PSCommandPath -Raw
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

    if ($updaterRefreshResidue) {
        Invoke-Git @('restore', '--source=HEAD', '--worktree', '--', 'tools/Update-PolskiSwiat.ps1')
        $remainingDirty = @(& git status --porcelain --untracked-files=all)
        if ($LASTEXITCODE -ne 0 -or $remainingDirty.Count -gt 0) {
            throw 'Could not safely clear the verified updater self-refresh residue; automatic update stopped before merge.'
        }
        Write-Log 'Verified updater self-refresh residue cleared; working tree is clean.'
    }

    # Load the trusted Telegram helper from fetched origin/main before any source
    # or service changes. This also upgrades stale local helper copies safely.
    $remoteTelegramContent = (& git show ("origin/" + $Branch + ":tools/Telegram-Notifications.ps1") | Out-String)
    if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($remoteTelegramContent)) {
        $remoteTelegramPath = Join-Path $StateDir 'Telegram-Notifications.remote.ps1'
        try {
            Set-Content -LiteralPath $remoteTelegramPath -Value $remoteTelegramContent -Encoding UTF8
            . $remoteTelegramPath
            Write-Log 'Loaded Telegram notification helper from fetched origin/main.'
        } finally {
            Remove-Item -LiteralPath $remoteTelegramPath -Force -ErrorAction SilentlyContinue
        }
    } else {
        Write-Log 'WARNING: trusted Telegram helper could not be loaded from origin/main; using the local helper if available.'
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

    try {
        # Service discovery and shutdown are part of the transaction. Any failure
        # after the first stop attempt must enter the same rollback path.
        $previewWasRunning = (Get-PublicPreviewProcesses).Count -gt 0
        if ($apiWasRunning) {
            Write-Log 'Stopping Leo API before updating dependencies.'
            Stop-LeoApi
        }
        if ($previewWasRunning) {
            Write-Log 'Stopping public Vite preview before dependency installation.'
            Stop-PublicPreview
        }

        $mergeAttempted = $true
        Invoke-Git @('merge', '--ff-only', "origin/$Branch")
        $dependenciesTouched = $true
        & npm.cmd ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed with exit code $LASTEXITCODE." }

        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "The production build failed with exit code $LASTEXITCODE." }

        $dataServerInstaller = Join-Path $ProjectRoot 'INSTALL_DATA_SERVER.ps1'
        if (Test-Path -LiteralPath $dataServerInstaller) {
            $dataInstallerLog = Join-Path $StateDir 'install-data-server-task.log'
            & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $dataServerInstaller -InstallOnly *> $dataInstallerLog
            if ($LASTEXITCODE -ne 0) { throw "Data server task installation failed with exit code $LASTEXITCODE. See $dataInstallerLog." }
            Write-Log 'Separate SQLite data-server task is installed/verified. Existing Watchdog task was not changed.'
        }

        if ($apiWasRunning) {
            Start-LeoApi
            Write-Log 'Leo API restarted and passed its health check after update.'
        }
        if ($previewWasRunning) {
            Start-PublicWebsite
            Write-Log 'Public website restarted and passed index/asset checks after update.'
        }
        $updated = $true
        Write-Log "Update successful: $oldSha -> $newSha"
        if (Get-Command Send-TelegramNotification -ErrorAction SilentlyContinue) {
            [void](Send-TelegramNotification ("Polski Swiat Kids: update installed successfully.`n{0} -> {1}`nProduction build and required service checks passed." -f $oldSha.Substring(0,7), $newSha.Substring(0,7)))
        }
    } catch {
        $failure = $_.Exception.Message
        $rollbackOutcome = 'in-progress'
        $rollbackIssues = @()
        Write-Log "Update failed; starting rollback: $failure"

        $rollbackResult = Invoke-UpdateRollback `
            -OldSha $oldSha `
            -MergeAttempted $mergeAttempted `
            -DependenciesTouched $dependenciesTouched `
            -ApiWasRunning $apiWasRunning `
            -PreviewWasRunning $previewWasRunning
        $rollbackOutcome = $rollbackResult.Outcome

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
            $notice = 'Polski Swiat Kids: automatic update failed, but rollback was verified. The previous revision, build, and required service checks passed.'
        } elseif ($rollbackOutcome -eq 'failed') {
            $notice = 'Polski Swiat Kids: automatic update failed and rollback is INCOMPLETE. Check auto-update.log on the Windows computer before retrying.'
        } elseif ($rollbackOutcome -eq 'in-progress') {
            $notice = 'Polski Swiat Kids: automatic update failed; rollback status is uncertain. Check auto-update.log on the Windows computer before retrying.'
        } else {
            $notice = 'Polski Swiat Kids: automatic update failed before any service or source changes. Check auto-update.log on the Windows computer.'
        }
        [void](Send-TelegramNotification $notice)
        if (Get-Command Send-TelegramLogReport -ErrorAction SilentlyContinue) {
            $caption = "Polski Swiat Kids updater failure. Rollback status: $rollbackOutcome. Recent diagnostic log attached."
            [void](Send-TelegramLogReport -LogPath $LogFile -Caption $caption)
        }
    }
    if (-not $Scheduled) { Write-Error $_ }
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}
        if ($onlyUpdaterRefresh) {
            $localUpdaterContent = Get-Content -LiteralPath $PSCommandPath -Raw
            if ((& $normalizeLines $localUpdaterContent) -eq (& $normalizeLines $remoteUpdaterContent)) {
                $updaterRefreshResidue = $true
                Write-Log 'Recognized the exact trusted updater self-refresh residue from origin/main; it will be cleared immediately before the fast-forward merge.'
            }
        }
        if (-not $updaterRefreshResidue) {
            throw 'Local changes or untracked files were found. Automatic update skipped to protect your work.'
        }
    }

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

    try {
        # Service discovery and shutdown are part of the transaction. Any failure
        # after the first stop attempt must enter the same rollback path.
        $previewWasRunning = (Get-PublicPreviewProcesses).Count -gt 0
        if ($apiWasRunning) {
            Write-Log 'Stopping Leo API before updating dependencies.'
            Stop-LeoApi
        }
        if ($previewWasRunning) {
            Write-Log 'Stopping public Vite preview before dependency installation.'
            Stop-PublicPreview
        }

        $mergeAttempted = $true
        Invoke-Git @('merge', '--ff-only', "origin/$Branch")
        $dependenciesTouched = $true
        & npm.cmd ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed with exit code $LASTEXITCODE." }

        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "The production build failed with exit code $LASTEXITCODE." }

        $dataServerInstaller = Join-Path $ProjectRoot 'INSTALL_DATA_SERVER.ps1'
        if (Test-Path -LiteralPath $dataServerInstaller) {
            $dataInstallerLog = Join-Path $StateDir 'install-data-server-task.log'
            & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $dataServerInstaller -InstallOnly *> $dataInstallerLog
            if ($LASTEXITCODE -ne 0) { throw "Data server task installation failed with exit code $LASTEXITCODE. See $dataInstallerLog." }
            Write-Log 'Separate SQLite data-server task is installed/verified. Existing Watchdog task was not changed.'
        }

        if ($apiWasRunning) {
            Start-LeoApi
            Write-Log 'Leo API restarted and passed its health check after update.'
        }
        if ($previewWasRunning) {
            Start-PublicWebsite
            Write-Log 'Public website restarted and passed index/asset checks after update.'
        }
        $updated = $true
        Write-Log "Update successful: $oldSha -> $newSha"
        if (Get-Command Send-TelegramNotification -ErrorAction SilentlyContinue) {
            [void](Send-TelegramNotification ("Polski Swiat Kids: update installed successfully.`n{0} -> {1}`nProduction build and required service checks passed." -f $oldSha.Substring(0,7), $newSha.Substring(0,7)))
        }
    } catch {
        $failure = $_.Exception.Message
        $rollbackOutcome = 'in-progress'
        $rollbackIssues = @()
        Write-Log "Update failed; starting rollback: $failure"

        $rollbackResult = Invoke-UpdateRollback `
            -OldSha $oldSha `
            -MergeAttempted $mergeAttempted `
            -DependenciesTouched $dependenciesTouched `
            -ApiWasRunning $apiWasRunning `
            -PreviewWasRunning $previewWasRunning
        $rollbackOutcome = $rollbackResult.Outcome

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
            $notice = 'Polski Swiat Kids: automatic update failed, but rollback was verified. The previous revision, build, and required service checks passed.'
        } elseif ($rollbackOutcome -eq 'failed') {
            $notice = 'Polski Swiat Kids: automatic update failed and rollback is INCOMPLETE. Check auto-update.log on the Windows computer before retrying.'
        } elseif ($rollbackOutcome -eq 'in-progress') {
            $notice = 'Polski Swiat Kids: automatic update failed; rollback status is uncertain. Check auto-update.log on the Windows computer before retrying.'
        } else {
            $notice = 'Polski Swiat Kids: automatic update failed before any service or source changes. Check auto-update.log on the Windows computer.'
        }
        [void](Send-TelegramNotification $notice)
        if (Get-Command Send-TelegramLogReport -ErrorAction SilentlyContinue) {
            $caption = "Polski Swiat Kids updater failure. Rollback status: $rollbackOutcome. Recent diagnostic log attached."
            [void](Send-TelegramLogReport -LogPath $LogFile -Caption $caption)
        }
    }
    if (-not $Scheduled) { Write-Error $_ }
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}