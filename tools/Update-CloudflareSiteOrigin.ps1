[CmdletBinding()]
param([switch]$Once)

$ErrorActionPreference = 'Stop'
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$ConfigPath = Join-Path $StateDir 'cloudflare-origin-sync.json'
$SiteUrlPath = Join-Path $StateDir 'site-url.txt'
$LogPath = Join-Path $StateDir 'cloudflare-site-origin-sync.log'
$ApiRoot = 'https://api.cloudflare.com/client/v4'
$ExpectedSitePath = '/polski-swiat-kids/'
Add-Type -AssemblyName System.Net.Http
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogPath -Encoding UTF8 -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message)
}

function Get-Config {
    if (-not (Test-Path -LiteralPath $ConfigPath)) { throw 'Cloudflare origin sync is not configured. Configure the existing Cloudflare origin sync first.' }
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
    $response = $null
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

function Get-OtherBindingsFingerprint($Bindings) {
    $items = @($Bindings | Where-Object { $_.name -ne 'SITE_ORIGIN' } | Sort-Object name)
    return ConvertTo-Json -InputObject $items -Depth 40 -Compress
}

function Assert-ActiveDeployment($Deployment, [string]$VersionId) {
    $versions = @($Deployment.versions)
    if (-not $Deployment -or $versions.Count -ne 1 -or
        [double]$versions[0].percentage -ne 100 -or
        [string]$versions[0].version_id -ne $VersionId) {
        throw 'The latest Worker version is not the sole version serving 100% of traffic. Refusing to modify an uncertain deployment.'
    }
}

function Get-ValidatedSiteOrigin {
    if (-not (Test-Path -LiteralPath $SiteUrlPath)) { throw 'The site URL file was not found.' }
    $rawUrl = (Get-Content -LiteralPath $SiteUrlPath -Raw).Trim()
    if ([string]::IsNullOrWhiteSpace($rawUrl)) { throw 'The site URL file is empty.' }
    $uri = $null
    if (-not [Uri]::TryCreate($rawUrl, [UriKind]::Absolute, [ref]$uri)) { throw 'The site URL is not an absolute URL.' }
    if ($uri.Scheme -ne 'https' -or $uri.Host -notmatch '^[a-z0-9-]+\.trycloudflare\.com$' -or
        $uri.AbsolutePath -ne $ExpectedSitePath -or $uri.Query -or $uri.Fragment -or $uri.UserInfo) {
        throw 'The site URL must be HTTPS on a *.trycloudflare.com host and use exactly /polski-swiat-kids/ with no query, fragment, or credentials.'
    }
    return $uri.GetLeftPart([UriPartial]::Authority)
}

function Test-FamilyGateway([string]$Origin) {
    $client = [System.Net.Http.HttpClient]::new()
    $response = $null
    try {
        $client.Timeout = [TimeSpan]::FromSeconds(12)
        $response = $client.GetAsync($Origin + $ExpectedSitePath).GetAwaiter().GetResult()
        $body = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        $status = [int]$response.StatusCode
        $cacheControl = [string]$response.Headers.CacheControl
        if ($status -ne 401 -or $body -notmatch '__site-access/login' -or
            $body -notmatch 'Leo’s Language World' -or $cacheControl -notmatch 'no-store') {
            throw 'The public site did not return the expected unauthenticated family-gateway page (HTTP 401, login route, and no-store). No Cloudflare settings were changed.'
        }
    } finally {
        if ($response) { $response.Dispose() }
        $client.Dispose()
    }
}

if (-not $Once) {
    Write-Host 'Run with -Once to validate the public family gateway and synchronize the Worker SITE_ORIGIN binding.' -ForegroundColor Yellow
    exit 0
}

try {
    $origin = Get-ValidatedSiteOrigin
    Test-FamilyGateway -Origin $origin
    $config = Get-Config

    $scriptName = [Uri]::EscapeDataString($config.WorkerName)
    $versionRoot = "$ApiRoot/accounts/$($config.AccountId)/workers/workers/$scriptName"
    $deploymentsUri = "$ApiRoot/accounts/$($config.AccountId)/workers/scripts/$scriptName/deployments?per_page=1"
    $latest = Invoke-CloudflareRequest -Method 'GET' -Uri ($versionRoot + '/versions/latest') -Token $config.Token
    if ([string]::IsNullOrWhiteSpace([string]$latest.id)) { throw 'Cloudflare did not return the latest Worker version ID.' }

    $deploymentList = Invoke-CloudflareRequest -Method 'GET' -Uri $deploymentsUri -Token $config.Token
    $active = @($deploymentList.deployments | Select-Object -First 1)[0]
    Assert-ActiveDeployment -Deployment $active -VersionId ([string]$latest.id)

    $bindings = @($latest.bindings)
    $siteBindings = @($bindings | Where-Object { $_.name -eq 'SITE_ORIGIN' })
    if ($siteBindings.Count -gt 1) { throw 'The latest Worker version contains duplicate SITE_ORIGIN bindings.' }
    if ($siteBindings.Count -eq 1 -and $siteBindings[0].type -ne 'plain_text') {
        throw 'SITE_ORIGIN is not a plain_text binding. No Cloudflare settings were changed.'
    }
    if ($siteBindings.Count -eq 1 -and [string]$siteBindings[0].text -eq $origin) {
        Write-Log 'Family gateway health passed; Cloudflare SITE_ORIGIN is already current.'
        Write-Host 'No Cloudflare change needed; SITE_ORIGIN already matches the validated family site.' -ForegroundColor Green
        exit 0
    }

    $expectedOther = Get-OtherBindingsFingerprint -Bindings $bindings
    $patchBody = [ordered]@{
        env = [ordered]@{
            SITE_ORIGIN = [ordered]@{ type = 'plain_text'; text = $origin }
        }
    }
    $updated = Invoke-CloudflareRequest -Method 'PATCH' -Uri ($versionRoot + '/versions/latest?deploy=true') -Token $config.Token -JsonBody $patchBody
    if ([string]::IsNullOrWhiteSpace([string]$updated.id) -or [string]$updated.id -eq [string]$latest.id) {
        throw 'Cloudflare did not return a new Worker version after the SITE_ORIGIN update.'
    }

    $verifiedBindings = @($updated.bindings)
    $verified = @($verifiedBindings | Where-Object { $_.name -eq 'SITE_ORIGIN' })
    if ($verified.Count -ne 1 -or $verified[0].type -ne 'plain_text' -or $verified[0].text -ne $origin) {
        throw 'Cloudflare accepted the request but SITE_ORIGIN could not be verified in the returned version.'
    }
    if ((Get-OtherBindingsFingerprint -Bindings $verifiedBindings) -ne $expectedOther) {
        throw 'Cloudflare returned unexpected changes to other Worker bindings; manual inspection is required.'
    }

    $deployed = $false
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        $after = Invoke-CloudflareRequest -Method 'GET' -Uri $deploymentsUri -Token $config.Token
        $current = @($after.deployments | Select-Object -First 1)[0]
        $versions = @($current.versions)
        if ($versions.Count -eq 1 -and [double]$versions[0].percentage -eq 100 -and
            [string]$versions[0].version_id -eq [string]$updated.id) {
            $deployed = $true
            break
        }
        Start-Sleep -Seconds 2
    }
    if (-not $deployed) { throw 'The new Worker version was created, but its 100% active deployment could not be verified. Inspect Cloudflare deployment history.' }

    Write-Log 'Updated Cloudflare SITE_ORIGIN after validating the public family gateway.'
    Write-Host 'Cloudflare SITE_ORIGIN updated and the 100% deployment verified.' -ForegroundColor Green
} catch {
    Write-Log ('ERROR: ' + $_.Exception.Message)
    Write-Host ('Site origin sync failed: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
