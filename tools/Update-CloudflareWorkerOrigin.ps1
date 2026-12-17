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
$ApiRoot = 'https://api.cloudflare.com/client/v4'
Add-Type -AssemblyName System.Net.Http
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogPath -Encoding UTF8 -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message)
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

function Invoke-CloudflareRequest([string]$Method, [string]$Uri, [string]$Token, $MultipartSettings = $null) {
    $client = [System.Net.Http.HttpClient]::new()
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($Method), $Uri)
    $request.Headers.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $Token)
    $content = $null
    try {
        if ($null -ne $MultipartSettings) {
            $content = [System.Net.Http.MultipartFormDataContent]::new()
            $part = [System.Net.Http.StringContent]::new(($MultipartSettings | ConvertTo-Json -Depth 40 -Compress), [Text.Encoding]::UTF8, 'application/json')
            $content.Add($part, 'settings')
            $request.Content = $content
        }
        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        $raw = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        if (-not $response.IsSuccessStatusCode) { throw "Cloudflare API returned HTTP $([int]$response.StatusCode)." }
        $payload = $raw | ConvertFrom-Json
        if ($payload.success -ne $true) { throw 'Cloudflare API rejected the settings update.' }
        return $payload.result
    } finally {
        if ($content) { $content.Dispose() }
        $request.Dispose()
        $client.Dispose()
    }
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
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($logon, $repeat) -Settings $settings -Description 'Synchronizes the healthy Leo Quick Tunnel origin to the Cloudflare Worker.' -Force | Out-Null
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
    if ($uri.Scheme -ne 'https' -or $uri.Host -notmatch '^[a-z0-9-]+\.trycloudflare\.com$' -or $uri.AbsolutePath -ne '/') {
        throw 'Leo tunnel URL must be an HTTPS Quick Tunnel origin without a path, query, or fragment.'
    }
    $health = Invoke-RestMethod -Uri ($origin + '/health') -TimeoutSec 8
    if (-not $health.ok -or -not $health.modelConfigured -or -not $health.ollamaAvailable -or -not $health.proxyAuthConfigured -or -not $health.dataProxyAuthConfigured) {
        throw 'Leo API health check did not confirm the model, Ollama, API proxy authentication, and data proxy authentication.'
    }

    $config = Get-Config
    $scriptName = [Uri]::EscapeDataString($config.WorkerName)
    $settingsUri = "$ApiRoot/accounts/$($config.AccountId)/workers/scripts/$scriptName/settings"
    $current = Invoke-CloudflareRequest -Method 'GET' -Uri $settingsUri -Token $config.Token
    $bindings = @($current.bindings)
    $secretBindings = @($bindings | Where-Object { $_.type -in @('secret_text', 'inherit') })
    if ($secretBindings.Count -gt 0) {
        $names = ($secretBindings | ForEach-Object { [string]$_.name } | Where-Object { $_ } | Sort-Object -Unique) -join ', '
        throw "Worker has secret or inherited bindings ($names). Refusing to PATCH settings because this legacy endpoint inherits from the latest uploaded version, which may not be deployed. No Cloudflare settings were changed."
    }

    $originBindingFound = $false
    $nextBindings = foreach ($binding in $bindings) {
        if ($binding.name -eq 'LOCAL_AI_ORIGIN') {
            $originBindingFound = $true
            [ordered]@{ type = 'plain_text'; name = 'LOCAL_AI_ORIGIN'; text = $origin }
        } else {
            $binding
        }
    }
    if (-not $originBindingFound) {
        $nextBindings = @($nextBindings) + @([ordered]@{ type = 'plain_text'; name = 'LOCAL_AI_ORIGIN'; text = $origin })
    } else {
        $nextBindings = @($nextBindings)
    }

    $existingOrigin = ($bindings | Where-Object { $_.name -eq 'LOCAL_AI_ORIGIN' } | Select-Object -First 1).text
    if ($existingOrigin -eq $origin) {
        Write-Log 'Tunnel health passed; Cloudflare LOCAL_AI_ORIGIN is already current.'
        Write-Host 'No Cloudflare change needed; LOCAL_AI_ORIGIN already matches the healthy Leo tunnel.' -ForegroundColor Green
        exit 0
    }

    $settings = [ordered]@{ bindings = @($nextBindings) }
    $updated = Invoke-CloudflareRequest -Method 'PATCH' -Uri ($settingsUri + '?bindings_inherit=strict') -Token $config.Token -MultipartSettings $settings
    $verifiedBindings = @($updated.bindings)
    $verified = $verifiedBindings | Where-Object { $_.name -eq 'LOCAL_AI_ORIGIN' } | Select-Object -First 1
    if (-not $verified -or $verified.text -ne $origin) { throw 'Cloudflare accepted the request but LOCAL_AI_ORIGIN could not be verified in the returned settings.' }
    $expectedOther = @($bindings | Where-Object { $_.name -ne 'LOCAL_AI_ORIGIN' } | Sort-Object name | ConvertTo-Json -Depth 40 -Compress)
    $actualOther = @($verifiedBindings | Where-Object { $_.name -ne 'LOCAL_AI_ORIGIN' } | Sort-Object name | ConvertTo-Json -Depth 40 -Compress)
    if ($expectedOther -ne $actualOther) { throw 'Cloudflare returned unexpected changes to other Worker bindings; manual inspection is required.' }

    Write-Log 'Updated Cloudflare LOCAL_AI_ORIGIN after a successful Leo health check.'
    Write-Host 'Cloudflare LOCAL_AI_ORIGIN updated and verified.' -ForegroundColor Green
} catch {
    Write-Log ('ERROR: ' + $_.Exception.Message)
    Write-Host ('Origin sync failed: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
