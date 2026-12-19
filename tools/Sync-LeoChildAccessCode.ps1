[CmdletBinding()]
param([switch]$Once)

$ErrorActionPreference = 'Stop'
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$ConfigPath = Join-Path $StateDir 'cloudflare-origin-sync.json'
$CodePath = Join-Path $StateDir 'child-access-code.dpapi'
$FingerprintPath = Join-Path $StateDir 'child-access-code.sha256'
$LogPath = Join-Path $StateDir 'leo-connection-manager.log'
$ApiRoot = 'https://api.cloudflare.com/client/v4'
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogPath -Encoding UTF8 -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message)
}
function New-ChildAccessCode {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}
function Get-ChildAccessCode {
    if (-not (Test-Path -LiteralPath $CodePath)) {
        $code = New-ChildAccessCode
        $secure = ConvertTo-SecureString -String $code -AsPlainText -Force
        try {
            $protected = ConvertFrom-SecureString -SecureString $secure
            $temp = $CodePath + '.tmp'
            Set-Content -LiteralPath $temp -Value $protected -Encoding ASCII -NoNewline
            Move-Item -LiteralPath $temp -Destination $CodePath -Force
        } finally { $secure.Dispose() }
        Write-Log 'A new child access code was generated and protected with Windows DPAPI for the current user.'
        return $code
    }
    $protected = (Get-Content -LiteralPath $CodePath -Raw).Trim()
    if ([string]::IsNullOrWhiteSpace($protected)) { throw 'The protected child access code file is empty. It was not overwritten.' }
    $secure = ConvertTo-SecureString -String $protected
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
}
function Get-Config {
    if (-not (Test-Path -LiteralPath $ConfigPath)) { throw 'Cloudflare API configuration is missing. Run Update-CloudflareWorkerOrigin.ps1 -Configure once.' }
    $config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    foreach ($field in @('AccountId','WorkerName','TokenProtected')) {
        if ([string]::IsNullOrWhiteSpace([string]$config.$field)) { throw "Cloudflare configuration is missing $field." }
    }
    if ($config.AccountId -notmatch '^[a-f0-9]{32}$' -or $config.WorkerName -notmatch '^[a-z0-9_][a-z0-9-_]*$') {
        throw 'Cloudflare configuration has an invalid account or Worker identifier.'
    }
    $secure = ConvertTo-SecureString -String $config.TokenProtected
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $config | Add-Member -NotePropertyName Token -NotePropertyValue ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)) -Force }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
    return $config
}
function Invoke-Cf([string]$Method,[string]$Uri,[string]$Token,$Body=$null) {
    $headers = @{ Authorization = 'Bearer ' + $Token }
    try {
        if ($null -eq $Body) {
            $response = Invoke-RestMethod -Method $Method -Uri $Uri -Headers $headers -TimeoutSec 20
        } else {
            $json = ConvertTo-Json -InputObject $Body -Depth 20 -Compress
            $response = Invoke-RestMethod -Method $Method -Uri $Uri -Headers $headers -ContentType 'application/json' -Body $json -TimeoutSec 20
        }
    } catch {
        $status = ''
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = ' HTTP ' + [int]$_.Exception.Response.StatusCode }
        throw ('Cloudflare API request failed' + $status + '. Check token permissions and Worker configuration; response details are intentionally suppressed.')
    }
    if ($response.success -ne $true) { throw 'Cloudflare API rejected the child access code synchronization request.' }
    return $response.result
}

try {
    $code = Get-ChildAccessCode
    if ($code.Length -lt 16) { throw 'The locally protected child access code is too short; refusing to publish it.' }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $fingerprint = ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($code)))).Replace('-', '').ToLowerInvariant() } finally { $sha.Dispose() }
    $previous = if (Test-Path -LiteralPath $FingerprintPath) { (Get-Content -LiteralPath $FingerprintPath -Raw).Trim() } else { '' }
    if ($previous -eq $fingerprint) {
        Write-Log 'Cloudflare CHILD_ACCESS_CODE fingerprint is current; no secret rotation required.'
        Write-Host 'Cloudflare CHILD_ACCESS_CODE is already synchronized.' -ForegroundColor Green
        exit 0
    }

    $config = Get-Config
    $name = [Uri]::EscapeDataString($config.WorkerName)
    $versionRoot = "$ApiRoot/accounts/$($config.AccountId)/workers/workers/$name"
    $deploymentsUri = "$ApiRoot/accounts/$($config.AccountId)/workers/scripts/$name/deployments?per_page=1"
    $latest = Invoke-Cf -Method 'GET' -Uri ($versionRoot + '/versions/latest') -Token $config.Token
    if ([string]::IsNullOrWhiteSpace([string]$latest.id)) { throw 'Cloudflare did not return the latest Worker version ID.' }
    $deployments = Invoke-Cf -Method 'GET' -Uri $deploymentsUri -Token $config.Token
    $active = @($deployments.deployments | Select-Object -First 1)[0]
    $activeVersions = @($active.versions)
    if (-not $active -or $activeVersions.Count -ne 1 -or [double]$activeVersions[0].percentage -ne 100 -or
        [string]$activeVersions[0].version_id -ne [string]$latest.id) {
        throw 'Worker deployment is not a single 100% deployment of the latest version. Child access code synchronization was stopped without changing Cloudflare.'
    }

    $secretUri = "$ApiRoot/accounts/$($config.AccountId)/workers/scripts/$name/secrets"
    $null = Invoke-Cf -Method 'PUT' -Uri $secretUri -Token $config.Token -Body @{
        name = 'CHILD_ACCESS_CODE'
        text = $code
        type = 'secret_text'
    }

    $newVersion = Invoke-Cf -Method 'GET' -Uri ($versionRoot + '/versions/latest') -Token $config.Token
    if ([string]::IsNullOrWhiteSpace([string]$newVersion.id) -or [string]$newVersion.id -eq [string]$latest.id) {
        throw 'Cloudflare did not create a distinct Worker version for CHILD_ACCESS_CODE.'
    }
    $secretBinding = @($newVersion.bindings | Where-Object { $_.name -eq 'CHILD_ACCESS_CODE' -and $_.type -eq 'secret_text' })
    if ($secretBinding.Count -ne 1) { throw 'The new Worker version does not report exactly one CHILD_ACCESS_CODE binding.' }

    $deployment = Invoke-Cf -Method 'POST' -Uri $deploymentsUri.Split('?')[0] -Token $config.Token -Body @{
        strategy = 'percentage'
        versions = @(@{ version_id = [string]$newVersion.id; percentage = 100 })
        annotations = @{ 'workers/message' = 'Synchronize Leo child access code' }
    }
    if (-not $deployment.id) { throw 'Cloudflare did not confirm creation of the child access code deployment.' }

    $verified = $false
    for ($attempt=0; $attempt -lt 6; $attempt++) {
        $after = Invoke-Cf -Method 'GET' -Uri $deploymentsUri -Token $config.Token
        $current = @($after.deployments | Select-Object -First 1)[0]
        $versions = @($current.versions)
        if ($versions.Count -eq 1 -and [double]$versions[0].percentage -eq 100 -and [string]$versions[0].version_id -eq [string]$newVersion.id) {
            $verified = $true
            break
        }
        Start-Sleep -Seconds 2
    }
    if (-not $verified) { throw 'Cloudflare created the child access code version but its 100% deployment could not be verified. Keep the local code; inspect deployment history before retrying.' }

    Set-Content -LiteralPath $FingerprintPath -Value $fingerprint -Encoding ASCII
    Write-Log 'Cloudflare CHILD_ACCESS_CODE synchronized; the new Worker version is serving 100% of traffic.'
    Write-Host 'Cloudflare CHILD_ACCESS_CODE synchronized and deployment verified.' -ForegroundColor Green
} catch {
    Write-Log ('Child access code synchronization failed: ' + $_.Exception.Message)
    Write-Error $_.Exception.Message
    exit 1
}