param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$scriptPath = Join-Path $root 'tools/Update-CloudflareWorkerOrigin.ps1'
$helperPath = Join-Path $root 'tools/Telegram-Notifications.ps1'
$source = [IO.File]::ReadAllText($scriptPath)
$tokens = $null
$errors = $null
[System.Management.Automation.Language.Parser]::ParseFile($scriptPath, [ref]$tokens, [ref]$errors) | Out-Null
if ($errors.Count -gt 0) { throw ('Cloudflare origin sync PowerShell parse failed: ' + ($errors.Message -join '; ')) }

function Assert-Contract([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw $Message }
    Write-Host ('PASS: ' + $Message)
}

Assert-Contract ($source.Contains('Telegram-Notifications.ps1')) 'Origin sync loads the shared Telegram notification helper.'
Assert-Contract ($source.Contains('New-ScheduledTaskPrincipal') -and $source.Contains('WindowsIdentity]::GetCurrent().Name') -and $source.Contains('-LogonType Interactive')) 'Scheduled task runs as the same interactive Windows user that protects the DPAPI token.'
Assert-Contract ($source.Contains('$client.Timeout = [TimeSpan]::FromSeconds(15)')) 'Cloudflare HTTP requests have an explicit bounded timeout.'
Assert-Contract ($source.Contains('$response.Dispose()')) 'Cloudflare HTTP responses are disposed.'
Assert-Contract ($source.Contains('cloudflare-origin-sync-status.json') -and $source.Contains("Set-OriginSyncStatus -Status 'failed'")) 'Origin sync records health state to suppress repeated failure alerts.'
Assert-Contract ($source.Contains('Send-OriginSyncTelegram') -and $source.Contains('Repeated alerts are suppressed')) 'Origin sync reports transitions and documents alert deduplication.'
Assert-Contract ($source.Contains('100% deployment could not be verified') -and $source.Contains('Get-OtherBindingsFingerprint')) 'The existing deployment and non-origin binding safeguards remain present.'
Assert-Contract (Test-Path -LiteralPath $helperPath) 'Shared Telegram helper exists.'
$helper = [IO.File]::ReadAllText($helperPath)
Assert-Contract ($helper.Contains('function Send-TelegramNotification')) 'Shared helper exposes the notification function used by the synchronizer.'
Write-Host 'Cloudflare origin sync contract tests completed.'
