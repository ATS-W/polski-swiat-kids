
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$TaskName = 'PolskiSwiatKids-DataServer'
$BaseUrl = 'http://127.0.0.1:8789'
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$Secret = $null
$Token = $null
$ChildId = $null

function Write-StartupDiagnostics {
    Write-Host '--- SQLite data-server startup diagnostics ---'
    try {
        $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction Stop
        Write-Host ("Task state: {0}" -f $task.State)
        Write-Host ("Task action: {0} {1}" -f $task.Actions.Execute, $task.Actions.Arguments)
        $info = Get-ScheduledTaskInfo -TaskName $TaskName -ErrorAction Stop
        Write-Host ("Last run: {0}; last result: {1}; next run: {2}" -f $info.LastRunTime, $info.LastTaskResult, $info.NextRunTime)
    } catch { Write-Host ("Task query failed: {0}" -f $_.Exception.Message) }

    try {
        $processes = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
            Where-Object { $_.CommandLine -match 'local-data[\\/]+server\.mjs' })
        Write-Host ("Matching Node processes: {0}" -f $processes.Count)
        foreach ($process in $processes) {
            Write-Host ("PID {0}: {1}" -f $process.ProcessId, $process.CommandLine)
        }
    } catch { Write-Host ("Process query failed: {0}" -f $_.Exception.Message) }

    foreach ($file in @('data-server.log', 'data-server.stdout.log', 'data-server.stderr.log')) {
        $path = Join-Path $StateDir $file
        if (Test-Path -LiteralPath $path) {
            Write-Host ("--- {0} (last 80 lines) ---" -f $file)
            Get-Content -LiteralPath $path -Tail 80 | ForEach-Object { Write-Host $_ }
        } else {
            Write-Host ("{0}: not created" -f $file)
        }
    }

    try {
        $listener = @(Get-NetTCPConnection -LocalPort 8789 -State Listen -ErrorAction Stop)
        Write-Host ("Port 8789 listeners: {0}" -f $listener.Count)
        foreach ($item in $listener) {
            Write-Host ("PID {0} on {1}" -f $item.OwningProcess, $item.LocalAddress)
        }
    } catch { Write-Host ("Port query: {0}" -f $_.Exception.Message) }

    Write-Host '--- End startup diagnostics ---'
}

function Wait-Health([int]$Seconds = 30) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    do {
        try {
            $health = Invoke-RestMethod -Uri "$BaseUrl/health" -TimeoutSec 2
            if ($health.ok -and $health.database -eq 'sqlite' -and $health.proxyAuthConfigured) {
                return $health
            }
        } catch { }
        Start-Sleep -Seconds 1
    } while ((Get-Date) -lt $deadline)

    Write-StartupDiagnostics
    throw "SQLite data API did not become healthy within $Seconds seconds."
}

function Invoke-DataApi([string]$Path, [string]$Method = 'GET', $Body = $null) {
    $headers = @{ 'X-Data-Proxy-Secret' = $Secret }
    if ($Token) { $headers.Authorization = "Bearer $Token" }

    $params = @{
        Uri = "$BaseUrl$Path"
        Method = $Method
        Headers = $headers
        TimeoutSec = 10
    }

    if ($null -ne $Body) {
        $params.ContentType = 'application/json'
        $params.Body = ($Body | ConvertTo-Json -Depth 20 -Compress)
    }

    Invoke-RestMethod @params
}

try {
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $nodeVersion = [version]((& $node --version).Trim().TrimStart('v'))
    if ($nodeVersion -lt [version]'22.13.0') {
        throw "Node.js 22.13+ required; found $nodeVersion."
    }

    Write-Host '1/6 Install separate data-server scheduled task in disposable runner.'
    & (Join-Path $PSScriptRoot '..\..\INSTALL_DATA_SERVER.ps1') -InstallOnly
    if (-not (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) {
        throw 'Installer did not register the data-server task.'
    }

    $Secret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'User')
    if ([string]::IsNullOrWhiteSpace($Secret)) {
        throw 'Installer did not persist the dedicated proxy secret.'
    }

    Write-Host '1b/6 Run the installer again and verify the existing task is left unchanged.'
    $taskBeforeRepeat = Get-ScheduledTask -TaskName $TaskName -ErrorAction Stop
    $taskActionBeforeRepeat = '{0}|{1}' -f $taskBeforeRepeat.Actions.Execute, $taskBeforeRepeat.Actions.Arguments

    # Do not capture Write-Host output. Verify success and compare the actual task action.
    & (Join-Path $PSScriptRoot '..\..\INSTALL_DATA_SERVER.ps1') -InstallOnly
    if (-not $?) {
        throw 'Second install-only run failed.'
    }

    $taskAfterRepeat = Get-ScheduledTask -TaskName $TaskName -ErrorAction Stop
    $taskActionAfterRepeat = '{0}|{1}' -f $taskAfterRepeat.Actions.Execute, $taskAfterRepeat.Actions.Arguments
    if ($taskActionAfterRepeat -cne $taskActionBeforeRepeat) {
        throw 'Second installer run changed the existing scheduled task action.'
    }

    Write-Host '2/6 Start scheduled task and check real loopback service.'
    Start-ScheduledTask -TaskName $TaskName
    Wait-Health | Out-Null

    Write-Host '3/6 Register disposable parent and write Polish/English progress.'
    # First-owner registration is protected by a one-time bootstrap code created
    # by the data service. Read it from the disposable runner's data directory;
    # never bypass the production registration contract in this integration test.
    $ownerSetupCodePath = Join-Path $StateDir 'data\\owner-setup-code.txt'
    if (-not (Test-Path -LiteralPath $ownerSetupCodePath)) {
        throw 'Data service did not create the one-time owner setup code.'
    }

    $ownerSetupCode = (Get-Content -LiteralPath $ownerSetupCodePath -Raw).Trim()
    if ([string]::IsNullOrWhiteSpace($ownerSetupCode)) {
        throw 'Data service created an empty owner setup code.'
    }

    $registration = Invoke-DataApi '/api/auth/register' 'POST' @{
        username = 'ci_parent_e2e'
        password = 'ci-only-long-password-2026'
        ownerSetupToken = $ownerSetupCode
    }

    $Token = $registration.token
    if ([string]::IsNullOrWhiteSpace($Token)) {
        throw 'Parent registration did not return a session token.'
    }

    $child = Invoke-DataApi '/api/children' 'POST' @{ name = 'CI Test' }
    $ChildId = $child.child.id

    $progress = @{
        baseRevision = 0
        operationId = 'ci-data-server-e2e-0001'
        data = @{
            'psk-xp' = '31'
            'psk-english-xp' = '17'
            'psk-completed-lessons' = '[1,2]'
        }
    }

    $saved = Invoke-DataApi "/api/children/$ChildId/progress" 'PUT' $progress
    if ($saved.revision -ne 1) {
        throw 'Progress was not saved at revision 1.'
    }

    Write-Host '4/6 Graceful shutdown must create and verify backup first.'
    $shutdown = Invoke-DataApi '/admin/shutdown' 'POST' @{}
    if (-not $shutdown.ok -or $shutdown.backupIntegrity -ne 'ok') {
        throw 'Shutdown did not confirm an integrity-checked backup.'
    }

    $deadline = (Get-Date).AddSeconds(25)
    do {
        $running = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
            Where-Object { $_.CommandLine -match 'local-data[\\/]+server\.mjs' })
        if ($running.Count -eq 0) { break }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)

    if ($running.Count -gt 0) {
        throw 'Data API process did not stop gracefully.'
    }

    Write-Host '5/6 Restart through Task Scheduler and verify persisted progress.'
    Start-ScheduledTask -TaskName $TaskName
    # Task Scheduler may defer a second start until the next repetition trigger
    # after graceful shutdown. Allow a full 5-minute cycle plus 2 minutes of
    # scheduling and service-startup margin on slower Windows runners.
    Wait-Health -Seconds 420 | Out-Null

    $restored = Invoke-DataApi "/api/children/$ChildId/progress"
    if ($restored.revision -ne 1 -or $restored.data.'psk-xp' -ne '31' -or $restored.data.'psk-english-xp' -ne '17') {
        throw 'Progress did not survive service shutdown and restart.'
    }

    Write-Host '6/6 Verify backup files and SQLite integrity.'
    $backupDir = Join-Path $StateDir 'data\backups'
    $backups = @(Get-ChildItem -LiteralPath $backupDir -Filter '*.sqlite' -File | Sort-Object LastWriteTimeUtc)
    if ($backups.Count -lt 2) {
        throw "Expected startup and shutdown backups; found $($backups.Count)."
    }

    $integrity = & $node --input-type=module -e "import {DatabaseSync} from 'node:sqlite'; const db=new DatabaseSync(process.argv[1],{readOnly:true}); const r=db.prepare('PRAGMA integrity_check').get(); db.close(); if(r.integrity_check!=='ok') process.exit(2); console.log(r.integrity_check)" $backups[-1].FullName
    if ($LASTEXITCODE -ne 0 -or ($integrity -join '').Trim() -ne 'ok') {
        throw 'Latest SQLite backup failed integrity_check.'
    }

    Write-Host 'PASS: install, task start, auth, progress write, backup, graceful stop, restart and persistence.'
}
finally {
    try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue } catch { }

    try {
        $processes = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
            Where-Object { $_.CommandLine -match 'local-data[\\/]+server\.mjs' })
        foreach ($process in $processes) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
        }
    } catch { }

    try { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue } catch { }
    [Environment]::SetEnvironmentVariable('PSK_DATA_PROXY_SECRET', $null, 'User')
}
