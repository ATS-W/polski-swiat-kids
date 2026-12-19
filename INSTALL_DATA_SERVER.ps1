[CmdletBinding()]
param([switch]$InstallOnly)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$StartScript = Join-Path $Root 'tools\Start-DataServer.ps1'
$TaskName = 'PolskiSwiatKids-DataServer'

if (-not (Test-Path -LiteralPath $StartScript)) { throw 'tools\Start-DataServer.ps1 was not found.' }
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw 'Install Node.js 22.13 or newer first.' }
$nodeVersionText = (& node.exe --version).Trim()
try { $nodeVersion = [version]($nodeVersionText.TrimStart('v')) } catch { throw 'Could not determine the installed Node.js version.' }
if ($nodeVersion -lt [version]'22.13.0') { throw "Node.js 22.13 or newer is required. Installed version: $nodeVersionText" }

$secret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'User')
if ([string]::IsNullOrWhiteSpace($secret)) {
    $secret = [Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET', 'Machine')
}
if ([string]::IsNullOrWhiteSpace($secret)) {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $secret = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    [Environment]::SetEnvironmentVariable('PSK_DATA_PROXY_SECRET', $secret, 'User')
}
$env:PSK_DATA_PROXY_SECRET = $secret
$env:DATA_PORT = '8789'
$env:PSK_DATA_DIR = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids\data'

$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
$launcherScript = Join-Path $Root 'tools\Start-DataServer-Hidden.vbs'
if (-not (Test-Path -LiteralPath $launcherScript)) { throw 'tools\Start-DataServer-Hidden.vbs was not found.' }
$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
$argument = '"' + $launcherScript + '" "' + $StartScript + '"'
$action = New-ScheduledTaskAction -Execute $wscript -Argument $argument
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$periodic = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 3)

$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existingTask) {
    # The updater normally runs without elevation. Re-registering an existing
    # task can fail with Access Denied even when its configuration is already
    # correct, so verify its action and leave the registered task untouched.
    $expectedExecutable = [System.IO.Path]::GetFullPath($wscript)
    $existingActions = @($existingTask.Actions)
    if ($existingActions.Count -ne 1) {
        throw "The existing scheduled task '$TaskName' has an unexpected action count; refusing to overwrite it."
    }

    $existingExecutable = [Environment]::ExpandEnvironmentVariables([string]$existingActions[0].Execute)
    $existingArguments = [string]$existingActions[0].Arguments
    if (-not [string]::Equals($existingExecutable, $expectedExecutable, [System.StringComparison]::OrdinalIgnoreCase) -or
        $existingArguments.IndexOf($launcherScript, [System.StringComparison]::OrdinalIgnoreCase) -lt 0 -or
        $existingArguments.IndexOf($StartScript, [System.StringComparison]::OrdinalIgnoreCase) -lt 0) {
        throw "The existing scheduled task '$TaskName' does not point to this installation; refusing to overwrite it without explicit repair."
    }

    Write-Host "The separate SQLite data-server task already exists and its launcher is valid; leaving its registration unchanged."
} else {
    # Create only when absent. Do not use -Force: it can request replacement
    # rights the non-elevated updater does not have.
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($atLogon, $periodic) -Principal $principal -Settings $settings -Description 'Keeps the loopback-only Polski Swiat Kids SQLite data API available. Does not modify the existing Watchdog task.' | Out-Null
    Write-Host 'The separate SQLite data-server task was created. Existing Watchdog settings were not changed.'
}

if (-not $InstallOnly) {
    & $StartScript
    if (-not $?) { throw 'The data API could not be started. Check %LOCALAPPDATA%\PolskiSwiatKids\data-server.log.' }
    Write-Host 'SQLite data API is running on 127.0.0.1:8789.'
} else {
    Write-Host 'Install-only mode: the scheduled task will start the data API after the updater releases its lock.'
}
