# Leo Connection Manager. Starts local AI, captures a healthy Quick Tunnel,
# then invokes the existing guarded Cloudflare origin synchronizer.
[CmdletBinding()]
param([switch]$InstallTask, [switch]$Once)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$LogPath = Join-Path $StateDir 'leo-connection-manager.log'
$UrlPath = Join-Path $StateDir 'leo-tunnel-url.txt'
$TunnelOut = Join-Path $StateDir 'leo-tunnel.stdout.log'
$TunnelErr = Join-Path $StateDir 'leo-tunnel.stderr.log'
$ApiUrl = 'http://127.0.0.1:8788'
$OllamaUrl = 'http://127.0.0.1:11434'
$Model = 'qwen2.5:3b'
$TaskName = 'PolskiSwiatKids-Leo-ConnectionManager'
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

function Write-Log([string]$Message) {
    Add-Content -LiteralPath $LogPath -Encoding UTF8 -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message)
}
function Get-UserSecret([string]$Name) {
    foreach ($scope in @('User', 'Machine', 'Process')) {
        $value = [Environment]::GetEnvironmentVariable($Name, $scope)
        if (-not [string]::IsNullOrWhiteSpace($value)) { return $value }
    }
    return ''
}
function New-Secret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}
function Ensure-Secret([string]$Name) {
    $value = Get-UserSecret $Name
    if ([string]::IsNullOrWhiteSpace($value)) {
        $value = New-Secret
        [Environment]::SetEnvironmentVariable($Name, $value, 'User')
        Write-Log "$Name generated and stored in the current Windows user environment."
    }
    [Environment]::SetEnvironmentVariable($Name, $value, 'Process')
    return $value
}
function Test-Ollama {
    try { $null = Invoke-RestMethod -Uri ($OllamaUrl + '/api/tags') -TimeoutSec 3; return $true } catch { return $false }
}
function Test-Api([string]$Secret, [string]$Url = $ApiUrl) {
    try {
        $h = Invoke-RestMethod -Uri ($Url + '/health') -Headers @{ 'X-Worker-Secret' = $Secret } -TimeoutSec 6
        return ($h.ok -eq $true -and $h.modelConfigured -eq $true -and $h.modelAvailable -eq $true -and $h.ollamaAvailable -eq $true -and $h.proxyAuthConfigured -eq $true -and $h.dataProxyAuthConfigured -eq $true)
    } catch { return $false }
}
function Test-DataApi {
    try {
        $h = Invoke-RestMethod -Uri 'http://127.0.0.1:8789/health' -TimeoutSec 4
        return ($h.ok -eq $true -and $h.database -eq 'sqlite' -and $h.proxyAuthConfigured -eq $true)
    } catch { return $false }
}
function Start-Ollama {
    if (Test-Ollama) { Write-Log 'Ollama already responds.'; return }
    $cmd = Get-Command ollama.exe -ErrorAction Stop
    Start-Process -FilePath $cmd.Source -ArgumentList 'serve' -WindowStyle Hidden | Out-Null
    $until = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $until) {
        if (Test-Ollama) { Write-Log 'Ollama service started.'; return }
        Start-Sleep -Seconds 2
    }
    throw 'Ollama did not become ready within 30 seconds.'
}
function Ensure-Model {
    $ollama = (Get-Command ollama.exe -ErrorAction Stop).Source
    $list = (& $ollama list 2>$null | Out-String)
    if ($list -notmatch '(?m)^qwen2\.5:3b\s') {
        Write-Log 'Downloading the configured qwen2.5:3b model.'
        & $ollama pull $Model | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Ollama model download failed.' }
    }
}
function Start-Api([string]$Secret, [string]$DataSecret) {
    if (Test-Api $Secret) { Write-Log 'Authenticated local API health check passed.'; return }
    $server = Join-Path $Root 'local-ai\server.mjs'
    if (-not (Test-Path -LiteralPath $server)) { throw 'local-ai/server.mjs was not found.' }
    $env:AI_PROXY_SECRET = $Secret
    $env:PSK_DATA_PROXY_SECRET = $DataSecret
    $env:OLLAMA_MODEL = $Model
    $env:ALLOWED_ORIGINS = 'https://ats-w.github.io,http://localhost:5173,http://localhost:4173'
    $serverPattern = [regex]::Escape($server)
    $processes = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine -match $serverPattern })
    foreach ($process in $processes) {
        Write-Log ("Restarting the project local AI API process {0} because authenticated health did not pass." -f $process.ProcessId)
        Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
    }
    if ($processes.Count -gt 0) { Start-Sleep -Seconds 2 }
    Start-Process -FilePath (Get-Command node.exe -ErrorAction Stop).Source -ArgumentList ('"' + $server + '"') -WorkingDirectory $Root -WindowStyle Hidden | Out-Null
    Write-Log 'Started local AI API process with the current Windows proxy credentials.'
    $until = (Get-Date).AddSeconds(35)
    while ((Get-Date) -lt $until) {
        if (Test-Api $Secret) { Write-Log 'Local AI API is healthy.'; return }
        Start-Sleep -Seconds 2
    }
    throw 'Local AI API did not pass authenticated health. Existing processes were not terminated.'
}
function Get-TunnelUrl {
    foreach ($file in @($TunnelErr, $TunnelOut)) {
        if (Test-Path -LiteralPath $file) {
            $m = [regex]::Match((Get-Content -LiteralPath $file -Raw), 'https://[a-z0-9-]+\.trycloudflare\.com')
            if ($m.Success) { return $m.Value }
        }
    }
    return ''
}
function Start-Tunnel([string]$Secret) {
    if (Test-Path -LiteralPath $UrlPath) {
        $saved = (Get-Content -LiteralPath $UrlPath -Raw).Trim().TrimEnd('/')
        if (Test-Api $Secret $saved) { Write-Log 'Saved Quick Tunnel origin is healthy; reusing it.'; return $saved }
    }
    $running = @(Get-CimInstance Win32_Process -Filter "Name = 'cloudflared.exe'" | Where-Object { $_.CommandLine -match 'tunnel.*--url.*127\.0\.0\.1:8788' })
    foreach ($process in $running) {
        Write-Log ("Restarting the manager-owned Leo Quick Tunnel process {0}; its saved origin did not pass health." -f $process.ProcessId)
        Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
    }
    if ($running.Count -gt 0) { Start-Sleep -Seconds 2 }
    $cmd = Get-Command cloudflared.exe -ErrorAction Stop
    Remove-Item -LiteralPath $TunnelOut, $TunnelErr -Force -ErrorAction SilentlyContinue
    $tunnelProcess = Start-Process -FilePath $cmd.Source -ArgumentList @('tunnel', '--url', $ApiUrl) -RedirectStandardOutput $TunnelOut -RedirectStandardError $TunnelErr -WindowStyle Hidden -PassThru
    $until = (Get-Date).AddSeconds(60)
    while ((Get-Date) -lt $until) {
        $url = Get-TunnelUrl
        if ($url) {
            Set-Content -LiteralPath $UrlPath -Value $url -Encoding ASCII
            if (Test-Api $Secret $url) {
                Write-Log 'New Quick Tunnel URL captured and authenticated health passed.'
                return $url
            }
        }
        Start-Sleep -Seconds 2
    }
    if (-not (Get-TunnelUrl) -and -not $tunnelProcess.HasExited) {
        Stop-Process -Id $tunnelProcess.Id -Force -ErrorAction SilentlyContinue
        Write-Log 'Stopped the tunnel process started by this run because it never published an origin; the next scheduled run can retry.'
    }
    throw 'Quick Tunnel did not pass authenticated health within 60 seconds. Check the tunnel stdout/stderr logs.'
}

if ($InstallTask) {
    $taskArguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $PSCommandPath + '" -Once'
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $taskArguments
    $triggers = @((New-ScheduledTaskTrigger -AtLogOn), (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)))
    $settings = New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4)
    $principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'Starts and monitors the loopback-only Leo API and Quick Tunnel.' -Force | Out-Null
    Write-Host "Installed $TaskName. Existing updater and site tasks were not modified." -ForegroundColor Green
    exit 0
}

try {
    $proxySecret = Ensure-Secret 'AI_PROXY_SECRET'
    $dataSecret = Ensure-Secret 'PSK_DATA_PROXY_SECRET'
    Start-Ollama
    Ensure-Model
    $dataStarter = Join-Path $PSScriptRoot 'Start-DataServer.ps1'
    if (-not (Test-Path -LiteralPath $dataStarter)) { throw 'Start-DataServer.ps1 was not found.' }
    & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $dataStarter
    if ($LASTEXITCODE -ne 0 -or -not (Test-DataApi)) { throw 'SQLite data API startup or health check failed. The manager will retry on its next scheduled run.' }
    Start-Api -Secret $proxySecret -DataSecret $dataSecret
    $origin = Start-Tunnel -Secret $proxySecret
    $secretSync = Join-Path $PSScriptRoot 'Sync-LeoWorkerSecret.ps1'
    if (-not (Test-Path -LiteralPath $secretSync)) { throw 'Sync-LeoWorkerSecret.ps1 was not found.' }
    & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $secretSync -Once
    if ($LASTEXITCODE -ne 0) { throw 'Cloudflare AI and parent-data gateway secret synchronization failed.' }

    $childCodeSync = Join-Path $PSScriptRoot 'Sync-LeoChildAccessCode.ps1'
    if (-not (Test-Path -LiteralPath $childCodeSync)) { throw 'Sync-LeoChildAccessCode.ps1 was not found.' }
    & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $childCodeSync -Once
    if ($LASTEXITCODE -ne 0) { throw 'Cloudflare CHILD_ACCESS_CODE synchronization failed.' }

    $sync = Join-Path $PSScriptRoot 'Update-CloudflareWorkerOrigin.ps1'
    if (-not (Test-Path -LiteralPath $sync)) { throw 'Update-CloudflareWorkerOrigin.ps1 was not found.' }
    & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $sync -Once
    if ($LASTEXITCODE -ne 0) { throw 'Cloudflare origin synchronization failed.' }
    Write-Log 'Connection manager completed successfully.'
    Write-Host 'Leo local API and tunnel are healthy.' -ForegroundColor Green
    Write-Host ('Tunnel origin: ' + $origin)
} catch {
    Write-Log ('ERROR: ' + $_.Exception.Message)
    Write-Error $_.Exception.Message
    exit 1
}
