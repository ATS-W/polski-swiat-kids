[CmdletBinding()]
param([switch]$InstallTask, [switch]$Once)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$LogPath = Join-Path $StateDir 'telegram-monitor.log'
$StatePath = Join-Path $StateDir 'telegram-monitor-state.json'
$ConfigPath = Join-Path $StateDir 'telegram-notifications.json'
$TaskName = 'PolskiSwiatKids-TelegramMonitor'
$Model = 'qwen2.5:3b'
$ApiUrl = 'http://127.0.0.1:8788'
$DataUrl = 'http://127.0.0.1:8789'
$OllamaUrl = 'http://127.0.0.1:11434'
$SiteUrl = 'https://ats-w.github.io/polski-swiat-kids/'
$ProjectSiteUrl = 'http://127.0.0.1:4173/polski-swiat-kids/'
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogPath -Encoding UTF8 -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message)
}

$telegramHelper = Join-Path $PSScriptRoot 'Telegram-Notifications.ps1'
if (-not (Test-Path -LiteralPath $telegramHelper)) { throw 'Telegram notification helper was not found.' }
. $telegramHelper

function Get-UserSecret([string]$Name) {
    foreach ($scope in @('Process', 'User', 'Machine')) {
        $value = [Environment]::GetEnvironmentVariable($Name, $scope)
        if (-not [string]::IsNullOrWhiteSpace($value)) { return $value }
    }
    return ''
}

function Test-Http([string]$Uri, [int]$TimeoutSec = 5, [hashtable]$Headers = @{}) {
    try {
        $response = Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec $TimeoutSec -Headers $Headers
        return ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400)
    } catch { return $false }
}

function Get-MonitorSnapshot {
    $result = [ordered]@{}
    $proxySecret = Get-UserSecret 'AI_PROXY_SECRET'

    try {
        $tags = Invoke-RestMethod -Uri ($OllamaUrl + '/api/tags') -TimeoutSec 4
        $models = @($tags.models | ForEach-Object { [string]$_.name })
        $result.Ollama = if ($models -contains $Model -or $models -contains ($Model + ':latest')) { 'OK' } else { 'MODEL_MISSING' }
    } catch { $result.Ollama = 'OFFLINE' }

    if ([string]::IsNullOrWhiteSpace($proxySecret)) {
        $result.LeoApi = 'SECRET_NOT_CONFIGURED'
    } else {
        try {
            $health = Invoke-RestMethod -Uri ($ApiUrl + '/health') -Headers @{ 'X-Worker-Secret' = $proxySecret } -TimeoutSec 5
            $healthy = $health.ok -eq $true -and $health.modelConfigured -eq $true -and $health.ollamaAvailable -eq $true -and $health.proxyAuthConfigured -eq $true
            $result.LeoApi = if ($healthy) { 'OK' } else { 'UNHEALTHY' }
        } catch { $result.LeoApi = 'OFFLINE' }
    }

    try {
        $dataHealth = Invoke-RestMethod -Uri ($DataUrl + '/health') -TimeoutSec 4
        $result.DataApi = if ($dataHealth.ok -eq $true -and $dataHealth.database -eq 'sqlite') { 'OK' } else { 'UNHEALTHY' }
    } catch { $result.DataApi = 'OFFLINE' }

    $result.LocalWebsite = if (Test-Http $ProjectSiteUrl) { 'OK' } else { 'OFFLINE' }
    $result.GitHubPages = if (Test-Http $SiteUrl 10) { 'OK' } else { 'OFFLINE' }

    $tunnelUrlPath = Join-Path $StateDir 'leo-tunnel-url.txt'
    if (-not (Test-Path -LiteralPath $tunnelUrlPath)) {
        $result.LeoTunnel = 'URL_NOT_FOUND'
    } elseif ([string]::IsNullOrWhiteSpace($proxySecret)) {
        $result.LeoTunnel = 'SECRET_NOT_CONFIGURED'
    } else {
        $origin = (Get-Content -LiteralPath $tunnelUrlPath -Raw).Trim().TrimEnd('/')
        if ($origin -notmatch '^https://[a-z0-9-]+\.trycloudflare\.com$') {
            $result.LeoTunnel = 'INVALID_URL'
        } else {
            try {
                $tunnelHealth = Invoke-RestMethod -Uri ($origin + '/health') -Headers @{ 'X-Worker-Secret' = $proxySecret } -TimeoutSec 8
                $result.LeoTunnel = if ($tunnelHealth.ok -eq $true -and $tunnelHealth.modelConfigured -eq $true -and $tunnelHealth.ollamaAvailable -eq $true) { 'OK' } else { 'UNHEALTHY' }
            } catch { $result.LeoTunnel = 'OFFLINE' }
        }
    }

    $taskNames = @(
        'PolskiSwiatKids-AutoUpdate',
        'PolskiSwiatKids-Leo-ConnectionManager',
        'PolskiSwiatKids-Leo-AutoStart',
        'PolskiSwiatKids-Web-AutoStart'
    )
    foreach ($taskName in $taskNames) {
        try {
            $task = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
            $info = Get-ScheduledTaskInfo -TaskName $taskName -ErrorAction Stop
            $result["Task:$taskName"] = if ($task.State -eq 'Disabled') { 'DISABLED' } elseif ($task.State -eq 'Running') { 'RUNNING' } elseif ($info.LastTaskResult -eq 0) { 'OK' } else { 'LAST_EXIT_' + [string]$info.LastTaskResult }
        } catch { $result["Task:$taskName"] = 'NOT_INSTALLED' }
    }

    return $result
}

function Format-MonitorReport([System.Collections.IDictionary]$Snapshot, [string]$Heading) {
    $lines = [System.Collections.Generic.List[string]]::new()
    $lines.Add($Heading)
    $lines.Add(('Time: {0}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')))
    foreach ($key in $Snapshot.Keys) {
        $lines.Add(('{0}: {1}' -f $key, $Snapshot[$key]))
    }
    return ($lines -join [Environment]::NewLine)
}

if ($InstallTask) {
    if (-not (Test-Path -LiteralPath $ConfigPath)) {
        throw 'Telegram is not configured. Run tools/Configure-TelegramNotifications.ps1 first.'
    }
    $taskArguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $PSCommandPath + '" -Once'
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $taskArguments
    $triggers = @(
        (New-ScheduledTaskTrigger -AtLogOn),
        (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650))
    )
    $settings = New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
    $principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'Checks Leo, Ollama, local data, tunnels, website and project tasks; sends Telegram status changes and daily reports.' -Force | Out-Null
    Write-Host "Installed $TaskName. It runs at sign-in and every 5 minutes as the current Windows user." -ForegroundColor Green
    exit 0
}

if (-not (Test-Path -LiteralPath $ConfigPath)) {
    Write-Log 'Telegram is not configured; monitoring skipped.'
    if ($Once) { Write-Error 'Telegram is not configured. Run tools/Configure-TelegramNotifications.ps1 first.'; exit 1 }
    exit 0
}

try {
    $snapshot = Get-MonitorSnapshot
    $previous = @{}
    if (Test-Path -LiteralPath $StatePath) {
        try { $previous = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json } catch { $previous = @{} }
    }
    $currentJson = $snapshot | ConvertTo-Json -Compress
    $previousJson = if ($previous.Snapshot) { $previous.Snapshot | ConvertTo-Json -Compress } else { '' }
    $today = Get-Date -Format 'yyyy-MM-dd'
    $statusChanged = $currentJson -ne $previousJson
    $dailyDue = [string]$previous.LastDailyReport -ne $today

    if ($statusChanged -or $dailyDue -or -not $previousJson) {
        $heading = if (-not $previousJson) { 'Leo’s Language World — monitoring started' } elseif ($statusChanged) { 'Leo’s Language World — status changed' } else { 'Leo’s Language World — daily report' }
        $message = Format-MonitorReport -Snapshot $snapshot -Heading $heading
        if (Send-TelegramNotification $message) {
            $state = [ordered]@{
                Snapshot = $snapshot
                LastDailyReport = if ($dailyDue) { $today } else { [string]$previous.LastDailyReport }
                LastNotificationAt = (Get-Date).ToString('o')
            }
            Set-Content -LiteralPath $StatePath -Value ($state | ConvertTo-Json -Depth 6) -Encoding UTF8
            Write-Log 'Telegram monitoring report sent.'
        } else {
            Write-Log 'Telegram report could not be sent; previous state retained so the next run retries.'
        }
    } else {
        Write-Log 'All monitored statuses are unchanged; no notification needed.'
    }

    if ($Once) { Write-Host (Format-MonitorReport -Snapshot $snapshot -Heading 'Current monitoring status') }
} catch {
    Write-Log 'Monitoring run failed; details suppressed to avoid logging credentials.'
    if ($Once) { Write-Error 'Monitoring run failed. See the local telegram-monitor.log without sharing secrets.'; exit 1 }
    exit 1
}
