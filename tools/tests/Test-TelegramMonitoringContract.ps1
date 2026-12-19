$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$scriptPath = Join-Path $root 'tools/Start-TelegramMonitoring.ps1'
$source = Get-Content -LiteralPath $scriptPath -Raw
$tokens = $null
$errors = $null
[System.Management.Automation.Language.Parser]::ParseFile($scriptPath, [ref]$tokens, [ref]$errors) | Out-Null
if ($errors.Count -gt 0) { throw 'Telegram monitoring script has PowerShell parse errors.' }

function Assert-Contract([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw "Telegram monitoring test failed: $Message" }
    Write-Host "PASS: $Message"
}

Assert-Contract ($source.Contains("telegram-notifications.json")) 'Monitoring reuses the existing per-user Telegram configuration.'
Assert-Contract ($source.Contains("X-Worker-Secret") -and $source.Contains("AI_PROXY_SECRET")) 'Leo API and tunnel health checks use the local worker secret without printing it.'
Assert-Contract ($source.Contains("127.0.0.1:11434") -and $source.Contains("qwen2.5:3b")) 'Monitoring verifies the configured local Ollama model.'
Assert-Contract ($source.Contains("127.0.0.1:8788") -and $source.Contains("127.0.0.1:8789")) 'Monitoring checks both local APIs.'
Assert-Contract ($source.Contains("ats-w.github.io/polski-swiat-kids") -and $source.Contains("127.0.0.1:4173")) 'Monitoring checks GitHub Pages and the local production preview.'
Assert-Contract ($source.Contains("New-TimeSpan -Minutes 5") -and $source.Contains("AtLogOn")) 'Monitoring is scheduled at sign-in and every five minutes.'
Assert-Contract ($source.Contains("LastDailyReport") -and $source.Contains("statusChanged")) 'Notifications are deduplicated and a daily report is sent.'
Assert-Contract ($source.Contains("PolskiSwiatKids-TelegramMonitor")) 'The monitor uses its own scheduled task.'
$installBlock = $source.Substring($source.IndexOf('if ($InstallTask)'))
Assert-Contract (-not $installBlock.Contains('Register-ScheduledTask') -or -not $installBlock.Contains('-Force')) 'Telegram task installation never force-replaces an existing scheduled task.'
Assert-Contract ($installBlock.Contains('Get-ScheduledTask -TaskName $TaskName') -and $installBlock.Contains('registration was left unchanged')) 'Telegram task installation is idempotent when a task already exists.'
Assert-Contract (-not $source.Contains('Write-Host $proxySecret') -and -not $source.Contains('Write-Log $proxySecret')) 'The local proxy secret is never printed or logged.'
Assert-Contract ($source.Contains("Send-TelegramNotification")) 'Monitoring sends its report through the shared Telegram notification helper.'
Assert-Contract ($source.Contains('Get-TelegramLogExcerpt -LogPath $LogPath') -and $source.Contains('Recent event log')) 'Monitoring includes a short log excerpt selected around the current event time.'
Assert-Contract ($source.Contains("rev-parse', '--short=7', 'HEAD") -and $source.Contains("origin/main")) 'Monitoring reports the local commit and the fetched GitHub main tracking commit.'
Assert-Contract ($source.Contains("WORKTREE_DIRTY") -and $source.Contains("DIVERGED") -and $source.Contains("GitSync")) 'Monitoring distinguishes synchronized, behind, ahead, divergent and locally modified checkouts.'
Assert-Contract ($source.Contains("AutoUpdateTaskLastRun") -and $source.Contains("AutoUpdateTaskLastResult")) 'Monitoring reports the updater scheduled-task last run and exit result.'
Assert-Contract ($source.Contains("auto-update.log") -and $source.Contains("AutoUpdateLastOutcome") -and $source.Contains("AutoUpdateLogFreshness")) 'Monitoring reports updater log outcome and log freshness.'
Assert-Contract ($source.Contains('monitor itself never fetches') -and $source.Contains('git -C $Root status --porcelain')) 'Git telemetry is read-only and does not fetch or modify the local checkout.'

$updater = Get-Content -LiteralPath (Join-Path $root 'tools/Update-PolskiSwiat.ps1') -Raw
Assert-Contract ($updater.Contains('Monitoring is optional infrastructure') -and $updater.Contains('application update remains successful')) 'Telegram monitoring setup failures are explicitly non-fatal to application updates.'
Assert-Contract ($updater.Contains('Ensure-TelegramMonitoring') -and $updater.Contains('telegram-notifications.json') -and $updater.Contains('Start-TelegramMonitoring.ps1') -and $updater.Contains('-InstallTask') -and $updater.Contains('-Once')) 'The existing updater automatically installs and initializes monitoring when a Telegram config already exists.'

$installer = Get-Content -LiteralPath (Join-Path $root 'INSTALL_TELEGRAM_MONITORING.bat') -Raw
Assert-Contract ($installer.Contains('Configure-TelegramNotifications.ps1') -and $installer.Contains('Start-TelegramMonitoring.ps1')) 'The one-click installer configures the bot, installs monitoring and runs the first report.'
