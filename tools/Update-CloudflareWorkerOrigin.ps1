[CmdletBinding()]
param(
    [switch]$Configure,
    [switch]$InstallTask,
    [switch]$Once
)

$ErrorActionPreference = 'Stop'
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$ConfigPath = Join-Path $StateDir 'cloudflare-origin-sync.json'
$UrlPath = Join-Path $StateDir 'leo-tunnel-url.txt'
$LogPath = Join-Path $StateDir 'cloudflare-origin-sync.log'
$TaskName = 'PolskiSwiatKids-CloudflareOriginSync'
$StatusPath = Join-Path $StateDir 'cloudflare-origin-sync-status.json'
$SecretFingerprintPath = Join-Path $StateDir 'local-ai-secret.sha256'
$ApiRoot = 'https://api.cloudflare.com/client/v4'
Add-Type -AssemblyName System.Net.Http
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogPath -Encoding UTF8 -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message)
}

. (Join-Path $PSScriptRoot 'Telegram-Notifications.ps1')

function Get-OriginSyncStatus {
    if (-not (Test-Path -LiteralPath $StatusPath)) { return 'unknown' }
    try {
        $state = Get-Content -LiteralPath $StatusPath -Raw | ConvertFrom-Json
        if ($state.Status -in @('healthy', 'failed')) { return [string]$state.Status }
    } catch { }
    return 'unknown'
}

function Set-OriginSyncStatus([ValidateSet('healthy', 'failed')][string]$Status) {
    [ordered]@{
        Status = $Status
        UpdatedAt = (Get-Date).ToUniversalTime().ToString('o')
    } | ConvertTo-Json | Set-Content -LiteralPath $StatusPath -Encoding UTF8
}

function Send-OriginSyncTelegram([string]$Message) {
    try {
        [void](Send-TelegramNotification $Message)
    } catch {
        Write-Log 'Telegram origin-sync notification failed; synchronization continues.'
    }
}

function Get-Config {
    if (-not (Test-Path -LiteralPath $ConfigPath)) { throw 'Cloudflare origin sync is not configured. Run with -Configure.' }
    $config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    foreach ($field in @('AccountId', 'WorkerName', 'TokenProtected')) {
        if ([string]::IsNullOrWhiteSpace([string]$config.$field)) { throw "Cloudflare configuration is missing $field." }
    }
    if ($config.AccountId -notmatch '^[a-f0-9]{32}$') { throw 'Cloudflare Account ID has an invalid format.' }
    if ($config.WorkerName -notmatch '^[a-z0-9_][a-z0-9-_]*$') { throw 'Cloudflare Worker name has an invalid format.' }
    $secure = ConvertTo-SecureString -String $config.TokenProtected
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $config | Add-Member -NotePropertyName Token -NotePropertyValue ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)) -Force }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
    return $config
}

function Invoke-CloudflareRequest([string]$Method, [string]$Uri, [string]$Token, $JsonBody = $null) {
    $client = [System.Net.Http.HttpClient]::new()
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($Method), $Uri)
    $request.Headers.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $Token)
    $content = $null
    try {
        if ($null -ne $JsonBody) {
            $json = ConvertTo-Json -InputObject $JsonBody -Depth 40 -Compress
            $content = [System.Net.Http.StringContent]::new($json, [Text.Encoding]::UTF8, 'application/json')
            $request.Content = $content
        }
        $client.Timeout = [TimeSpan]::FromSeconds(15)
        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        $raw = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        if (-not $response.IsSuccessStatusCode) { throw "Cloudflare API returned HTTP $([int]$response.StatusCode)." }
        $payload = $raw | ConvertFrom-Json
        if ($payload.success -ne $true) { throw 'Cloudflare API rejected the request.' }
        return $payload.result
    } finally {
        if ($content) { $content.Dispose() }
        if ($response) { $response.Dispose() }
        $request.Dispose()
        $client.Dispose()
    }
}

function Assert-CloudflareDeploymentBaseline([string]$LatestVersionId, $Deployment) {
    $versions = @($Deployment.versions)
    if (-not $Deployment -or $versions.Count -ne 1 -or
        [double]$versions[0].percentage -ne 100 -or
        [string]$versions[0].version_id -ne $LatestVersionId) {
        throw 'The latest uploaded Worker version is not the sole version serving 100% of traffic. Refusing to create or deploy a version from an uncertain baseline.'
    }
    return $true
}

function Get-OtherBindingsFingerprint($Bindings) {
    $items = @($Bindings | Where-Object { $_.name -ne 'LOCAL_AI_ORIGIN' } | Sort-Object name)
    return ConvertTo-Json -InputObject $items -Depth 40 -Compress
}

if ($Configure) {
    $accountId = (Read-Host 'Cloudflare Account ID (32 hexadecimal characters)').Trim()
    $workerName = (Read-Host 'Cloudflare Worker script name').Trim()
    if ($accountId -notmatch '^[a-f0-9]{32}$') { throw 'Invalid Cloudflare Account ID.' }
    if ($workerName -notmatch '^[a-z0-9_][a-z0-9-_]*$') { throw 'Invalid Worker name.' }
    $tokenSecure = Read-Host 'Cloudflare API token (Workers Scripts Write, account-scoped)' -AsSecureString
    if ($tokenSecure.Length -lt 20) { throw 'The API token appears too short.' }
    $protected = ConvertFrom-SecureString -SecureString $tokenSecure
    $tokenSecure.Dispose()
    [ordered]@{
        Version = 1
        AccountId = $accountId
        WorkerName = $workerName
        TokenProtected = $protected
        ConfiguredAt = (Get-Date).ToUniversalTime().ToString('o')
    } | ConvertTo-Json | Set-Content -LiteralPath $ConfigPath -Encoding UTF8
    Write-Host 'Cloudflare configuration saved with Windows DPAPI protection. Token value was not displayed or logged.' -ForegroundColor Green
    exit 0
}

if ($InstallTask) {
    if (-not (Test-Path -LiteralPath $ConfigPath)) { throw 'Configure Cloudflare credentials first with -Configure.' }
    $scriptPath = $PSCommandPath
    $arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $scriptPath + '" -Once'
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments
    $logon = New-ScheduledTaskTrigger -AtLogOn
    $repeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 2) -RepetitionDuration (New-TimeSpan -Days 3650)
    $settings = New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
    $principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($logon, $repeat) -Settings $settings -Principal $principal -Description 'Synchronizes the healthy Leo Quick Tunnel origin to the Cloudflare Worker as the DPAPI-configuring user.' -Force | Out-Null
    Write-Host "Installed separate hidden task $TaskName. Existing Watchdog and AutoUpdate tasks are not modified." -ForegroundColor Green
    exit 0
}

if (-not $Once) {
    Write-Host 'Run with -Configure once, then -InstallTask. Use -Once for a single synchronization check.' -ForegroundColor Yellow
    exit 0
}

try {
    if (-not (Test-Path -LiteralPath $UrlPath)) { throw 'Leo tunnel URL file was not found.' }
    $origin = (Get-Content -LiteralPath $UrlPath -Raw).Trim().TrimEnd('/')
    $uri = [Uri]$origin
    if ($uri.Scheme -ne 'https' -or $uri.Host -notmatch '^[a-z0-9-]+\.trycloudflare\.com    $latest = Invoke-CloudflareRequest -Method 'GET' -Uri ($workerVersionRoot + '/versions/latest') -Token $config.Token
    if ([string]::IsNullOrWhiteSpace([string]$latest.id)) {
        throw 'Cloudflare did not return the latest Worker version ID.'
    }

    $deploymentList = Invoke-CloudflareRequest -Method 'GET' -Uri $deploymentsUri -Token $config.Token
    $activeDeployment = @($deploymentList.deployments | Select-Object -First 1)[0]
    Assert-CloudflareDeploymentBaseline -LatestVersionId ([string]$latest.id) -Deployment $activeDeployment | Out-Null

    $bindings = @($latest.bindings)
    $originBindings = @($bindings | Where-Object { $_.name -eq 'LOCAL_AI_ORIGIN' })
    if ($originBindings.Count -gt 1) {
        throw 'The latest Worker version contains duplicate LOCAL_AI_ORIGIN bindings. No Cloudflare settings were changed.'
    }
    if ($originBindings.Count -eq 1 -and $originBindings[0].type -ne 'plain_text') {
        throw 'LOCAL_AI_ORIGIN is not a plain_text binding. No Cloudflare settings were changed.'
    }
    $existingOrigin = if ($originBindings.Count -eq 1) { [string]$originBindings[0].text } else { '' }
    if ($existingOrigin -eq $origin) {
        $previousStatus = Get-OriginSyncStatus
        Write-Log 'Tunnel health passed; Cloudflare LOCAL_AI_ORIGIN is already current.'
        if ($previousStatus -eq 'failed') {
            Send-OriginSyncTelegram 'Leo tunnel and Cloudflare origin synchronization have recovered. Health checks passed and the Worker origin is current.'
        }
        Set-OriginSyncStatus -Status 'healthy'
        Write-Host 'No Cloudflare change needed; LOCAL_AI_ORIGIN already matches the healthy Leo tunnel.' -ForegroundColor Green
        exit 0
    }

    $expectedOther = Get-OtherBindingsFingerprint -Bindings $bindings
    $patchBody = [ordered]@{
        env = [ordered]@{
            LOCAL_AI_ORIGIN = [ordered]@{
                type = 'plain_text'
                text = $origin
            }
        }
    }
    $updated = Invoke-CloudflareRequest -Method 'PATCH' -Uri ($workerVersionRoot + '/versions/latest?deploy=true') -Token $config.Token -JsonBody $patchBody
    if ([string]::IsNullOrWhiteSpace([string]$updated.id) -or [string]$updated.id -eq [string]$latest.id) {
        throw 'Cloudflare did not return a new Worker version after the origin update.'
    }

    $verifiedBindings = @($updated.bindings)
    $verified = @($verifiedBindings | Where-Object { $_.name -eq 'LOCAL_AI_ORIGIN' })
    if ($verified.Count -ne 1 -or $verified[0].type -ne 'plain_text' -or $verified[0].text -ne $origin) {
        throw 'Cloudflare accepted the request but LOCAL_AI_ORIGIN could not be verified in the returned version.'
    }
    $actualOther = Get-OtherBindingsFingerprint -Bindings $verifiedBindings
    if ($expectedOther -ne $actualOther) {
        throw 'Cloudflare returned unexpected changes to other Worker bindings; manual inspection is required.'
    }

    $deploymentVerified = $false
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        $afterDeployments = Invoke-CloudflareRequest -Method 'GET' -Uri $deploymentsUri -Token $config.Token
        $afterActive = @($afterDeployments.deployments | Select-Object -First 1)[0]
        $afterVersions = @($afterActive.versions)
        if ($afterVersions.Count -eq 1 -and [double]$afterVersions[0].percentage -eq 100 -and
            [string]$afterVersions[0].version_id -eq [string]$updated.id) {
            $deploymentVerified = $true
            break
        }
        Start-Sleep -Seconds 2
    }
    if (-not $deploymentVerified) {
        throw 'The new Worker version was created, but the active 100% deployment could not be verified. Check Cloudflare deployment history manually.'
    }

    Write-Log 'Updated Cloudflare LOCAL_AI_ORIGIN after a successful Leo health check.'
    Set-OriginSyncStatus -Status 'healthy'
    Send-OriginSyncTelegram 'Leo Cloudflare tunnel origin was updated. The Worker version and 100% deployment were verified successfully.'
    Write-Host 'Cloudflare LOCAL_AI_ORIGIN updated and verified.' -ForegroundColor Green
} catch {
    $previousStatus = Get-OriginSyncStatus
    Write-Log ('ERROR: ' + $_.Exception.Message)
    if ($previousStatus -ne 'failed') {
        Send-OriginSyncTelegram 'Leo Cloudflare origin synchronization failed. Check cloudflare-origin-sync.log on the Windows computer. Repeated alerts are suppressed until recovery.'
    }
    Set-OriginSyncStatus -Status 'failed'
    Write-Host ('Origin sync failed: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
 -or $uri.AbsolutePath -ne '/') {
        throw 'Leo tunnel URL must be an HTTPS Quick Tunnel origin without a path, query, or fragment.'
    }

    $config = Get-Config
    $proxySecret = [Environment]::GetEnvironmentVariable('AI_PROXY_SECRET', 'User')
    if ([string]::IsNullOrWhiteSpace($proxySecret)) {
        $proxySecret = [Environment]::GetEnvironmentVariable('AI_PROXY_SECRET', 'Machine')
    }
    if ([string]::IsNullOrWhiteSpace($proxySecret)) {
        $proxySecret = [Environment]::GetEnvironmentVariable('AI_PROXY_SECRET', 'Process')
    }
    if ([string]::IsNullOrWhiteSpace($proxySecret) -or $proxySecret.Length -lt 32) {
        throw 'AI_PROXY_SECRET is missing or too short. No Cloudflare settings were changed.'
    }

    # The local health endpoint is intentionally protected by X-Worker-Secret.
    # Never probe it without the same credential used by the Worker.
    $health = Invoke-RestMethod -Uri ($origin + '/health') -Headers @{ 'X-Worker-Secret' = $proxySecret } -TimeoutSec 8
    if (-not $health.ok -or -not $health.modelConfigured -or -not $health.ollamaAvailable -or -not $health.proxyAuthConfigured -or -not $health.dataProxyAuthConfigured) {
        throw 'Leo API health check did not confirm the model, Ollama, API proxy authentication, and data proxy authentication.'
    }

    $scriptName = [Uri]::EscapeDataString($config.WorkerName)
    $workerVersionRoot = "$ApiRoot/accounts/$($config.AccountId)/workers/workers/$scriptName"
    $deploymentsUri = "$ApiRoot/accounts/$($config.AccountId)/workers/scripts/$scriptName/deployments?per_page=1"

    # Cloudflare does not expose secret values for comparison. Keep only a local
    # SHA-256 fingerprint so the secret is uploaded only when it changes.
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $secretBytes = [Text.Encoding]::UTF8.GetBytes($proxySecret)
        $fingerprint = [BitConverter]::ToString($sha.ComputeHash($secretBytes)).Replace('-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
    $lastFingerprint = if (Test-Path -LiteralPath $SecretFingerprintPath) {
        (Get-Content -LiteralPath $SecretFingerprintPath -Raw).Trim()
    } else { '' }

    if ($lastFingerprint -ne $fingerprint) {
        $secretUri = "$ApiRoot/accounts/$($config.AccountId)/workers/scripts/$scriptName/secrets"
        $secretResult = Invoke-CloudflareRequest -Method 'PUT' -Uri $secretUri -Token $config.Token -JsonBody @{
            name = 'LOCAL_AI_SECRET'
            text = $proxySecret
            type = 'secret_text'
        }
        if ($secretResult.name -ne 'LOCAL_AI_SECRET' -or $secretResult.type -ne 'secret_text') {
            throw 'Cloudflare did not confirm the LOCAL_AI_SECRET binding. The local fingerprint was not updated.'
        }
        Set-Content -LiteralPath $SecretFingerprintPath -Value $fingerprint -Encoding ASCII
        Write-Log 'Synchronized the protected local AI credential to the Cloudflare Worker secret binding.'
    }

    $workerVersionRoot = "$ApiRoot/accounts/$($config.AccountId)/workers/workers/$scriptName"
    $deploymentsUri = "$ApiRoot/accounts/$($config.AccountId)/workers/scripts/$scriptName/deployments?per_page=1"
    $latest = Invoke-CloudflareRequest -Method 'GET' -Uri ($workerVersionRoot + '/versions/latest') -Token $config.Token
    if ([string]::IsNullOrWhiteSpace([string]$latest.id)) {
        throw 'Cloudflare did not return the latest Worker version ID.'
    }

    $deploymentList = Invoke-CloudflareRequest -Method 'GET' -Uri $deploymentsUri -Token $config.Token
    $activeDeployment = @($deploymentList.deployments | Select-Object -First 1)[0]
    Assert-CloudflareDeploymentBaseline -LatestVersionId ([string]$latest.id) -Deployment $activeDeployment | Out-Null

    $bindings = @($latest.bindings)
    $originBindings = @($bindings | Where-Object { $_.name -eq 'LOCAL_AI_ORIGIN' })
    if ($originBindings.Count -gt 1) {
        throw 'The latest Worker version contains duplicate LOCAL_AI_ORIGIN bindings. No Cloudflare settings were changed.'
    }
    if ($originBindings.Count -eq 1 -and $originBindings[0].type -ne 'plain_text') {
        throw 'LOCAL_AI_ORIGIN is not a plain_text binding. No Cloudflare settings were changed.'
    }
    $existingOrigin = if ($originBindings.Count -eq 1) { [string]$originBindings[0].text } else { '' }
    if ($existingOrigin -eq $origin) {
        $previousStatus = Get-OriginSyncStatus
        Write-Log 'Tunnel health passed; Cloudflare LOCAL_AI_ORIGIN is already current.'
        if ($previousStatus -eq 'failed') {
            Send-OriginSyncTelegram 'Leo tunnel and Cloudflare origin synchronization have recovered. Health checks passed and the Worker origin is current.'
        }
        Set-OriginSyncStatus -Status 'healthy'
        Write-Host 'No Cloudflare change needed; LOCAL_AI_ORIGIN already matches the healthy Leo tunnel.' -ForegroundColor Green
        exit 0
    }

    $expectedOther = Get-OtherBindingsFingerprint -Bindings $bindings
    $patchBody = [ordered]@{
        env = [ordered]@{
            LOCAL_AI_ORIGIN = [ordered]@{
                type = 'plain_text'
                text = $origin
            }
        }
    }
    $updated = Invoke-CloudflareRequest -Method 'PATCH' -Uri ($workerVersionRoot + '/versions/latest?deploy=true') -Token $config.Token -JsonBody $patchBody
    if ([string]::IsNullOrWhiteSpace([string]$updated.id) -or [string]$updated.id -eq [string]$latest.id) {
        throw 'Cloudflare did not return a new Worker version after the origin update.'
    }

    $verifiedBindings = @($updated.bindings)
    $verified = @($verifiedBindings | Where-Object { $_.name -eq 'LOCAL_AI_ORIGIN' })
    if ($verified.Count -ne 1 -or $verified[0].type -ne 'plain_text' -or $verified[0].text -ne $origin) {
        throw 'Cloudflare accepted the request but LOCAL_AI_ORIGIN could not be verified in the returned version.'
    }
    $actualOther = Get-OtherBindingsFingerprint -Bindings $verifiedBindings
    if ($expectedOther -ne $actualOther) {
        throw 'Cloudflare returned unexpected changes to other Worker bindings; manual inspection is required.'
    }

    $deploymentVerified = $false
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        $afterDeployments = Invoke-CloudflareRequest -Method 'GET' -Uri $deploymentsUri -Token $config.Token
        $afterActive = @($afterDeployments.deployments | Select-Object -First 1)[0]
        $afterVersions = @($afterActive.versions)
        if ($afterVersions.Count -eq 1 -and [double]$afterVersions[0].percentage -eq 100 -and
            [string]$afterVersions[0].version_id -eq [string]$updated.id) {
            $deploymentVerified = $true
            break
        }
        Start-Sleep -Seconds 2
    }
    if (-not $deploymentVerified) {
        throw 'The new Worker version was created, but the active 100% deployment could not be verified. Check Cloudflare deployment history manually.'
    }

    Write-Log 'Updated Cloudflare LOCAL_AI_ORIGIN after a successful Leo health check.'
    Set-OriginSyncStatus -Status 'healthy'
    Send-OriginSyncTelegram 'Leo Cloudflare tunnel origin was updated. The Worker version and 100% deployment were verified successfully.'
    Write-Host 'Cloudflare LOCAL_AI_ORIGIN updated and verified.' -ForegroundColor Green
} catch {
    $previousStatus = Get-OriginSyncStatus
    Write-Log ('ERROR: ' + $_.Exception.Message)
    if ($previousStatus -ne 'failed') {
        Send-OriginSyncTelegram 'Leo Cloudflare origin synchronization failed. Check cloudflare-origin-sync.log on the Windows computer. Repeated alerts are suppressed until recovery.'
    }
    Set-OriginSyncStatus -Status 'failed'
    Write-Host ('Origin sync failed: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
