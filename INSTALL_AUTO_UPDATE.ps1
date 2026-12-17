[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$TaskName = 'PolskiSwiatKids-AutoUpdate'
$Root = $PSScriptRoot
$Updater = Join-Path $Root 'tools\Update-PolskiSwiat.ps1'

if (-not (Test-Path $Updater)) { throw 'Updater script was not found. Run this installer from the project folder.' }
if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) { throw 'Install Git for Windows first.' }
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw 'Install Node.js 22.13 or newer first.' }
$nodeVersionText = (& node.exe --version).Trim()
if ($nodeVersionText -notmatch '^v(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$') { throw 'Could not determine the installed Node.js version.' }
$nodeMajor = [int]$Matches.major
$nodeMinor = [int]$Matches.minor
if ($nodeMajor -lt 22 -or ($nodeMajor -eq 22 -and $nodeMinor -lt 13)) { throw "Node.js 22.13 or newer is required. Installed version: $nodeVersionText" }
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'npm was not found. Reinstall Node.js with npm included.' }

$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
$argument = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $Updater + '" -Scheduled'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argument
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$periodic = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(3) -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($atLogon, $periodic) -Principal $principal -Settings $settings -Description 'Checks the trusted Polski Swiat Kids main branch every 30 minutes and safely updates the local app.' -Force | Out-Null

Write-Host ''
Write-Host 'Automatic update task installed.' -ForegroundColor Green
Write-Host 'Schedule: at Windows sign-in and every 30 minutes.'
Write-Host 'The task runs as your Windows user and does not need administrator privileges.'
Write-Host 'It skips updates if local files have uncommitted changes.'
Write-Host ''
Write-Host 'Starting the first update check now...'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Updater
if ($LASTEXITCODE -ne 0) {
    Write-Warning 'The first update check reported a problem. See %LOCALAPPDATA%\PolskiSwiatKids\auto-update.log'
} else {
    Write-Host 'First update check finished. See the log for details.'
}
Write-Host ''
Write-Host 'Log: %LOCALAPPDATA%\PolskiSwiatKids\auto-update.log'
) { throw 'Could not determine the installed Node.js version.' }
$nodeMajor = [int]$Matches.major
$nodeMinor = [int]$Matches.minor
if ($nodeMajor -lt 22 -or ($nodeMajor -eq 22 -and $nodeMinor -lt 13)) { throw "Node.js 22.13 or newer is required. Installed version: $nodeVersionText" }
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'npm was not found. Reinstall Node.js with npm included.' }

$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
$argument = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $Updater + '" -Scheduled'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argument
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$periodic = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(3) -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($atLogon, $periodic) -Principal $principal -Settings $settings -Description 'Checks the trusted Polski Swiat Kids main branch every 30 minutes and safely updates the local app.' -Force | Out-Null

Write-Host ''
Write-Host 'Automatic update task installed.' -ForegroundColor Green
Write-Host 'Schedule: at Windows sign-in and every 30 minutes.'
Write-Host 'The task runs as your Windows user and does not need administrator privileges.'
Write-Host 'It skips updates if local files have uncommitted changes.'
Write-Host ''
Write-Host 'Starting the first update check now...'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Updater
if ($LASTEXITCODE -ne 0) {
    Write-Warning 'The first update check reported a problem. See %LOCALAPPDATA%\PolskiSwiatKids\auto-update.log'
} else {
    Write-Host 'First update check finished. See the log for details.'
}
Write-Host ''
Write-Host 'Log: %LOCALAPPDATA%\PolskiSwiatKids\auto-update.log'
