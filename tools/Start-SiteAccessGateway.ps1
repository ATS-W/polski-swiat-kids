# Starts the loopback-only family access gateway.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$stateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$codeFile = Join-Path $stateDir 'site-access-code.txt'
$logFile = Join-Path $stateDir 'site-gateway.log'
$errorLog = Join-Path $stateDir 'site-gateway-error.log'
$node = (Get-Command node.exe -ErrorAction Stop).Source
$entry = Join-Path $projectRoot 'site-gateway/server.mjs'
if (-not (Test-Path -LiteralPath $codeFile)) { throw 'Family site access code is missing. Run tools/Initialize-SiteAccess.ps1 first.' }
if (-not (Test-Path -LiteralPath $entry)) { throw 'Site access gateway entry point is missing.' }
$existing = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object {
    $_.CommandLine -and $_.CommandLine -match [regex]::Escape($entry)
})
if ($existing.Count -eq 0) {
    Start-Process -FilePath $node -ArgumentList @($entry) -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $logFile -RedirectStandardError $errorLog | Out-Null
}
$ready = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 500
    $connection = [System.Net.Sockets.TcpClient]::new()
    try {
        $task = $connection.ConnectAsync('127.0.0.1', 4174)
        if ($task.Wait(500) -and $connection.Connected) { $ready = $true }
    } catch { }
    finally { $connection.Dispose() }
    if ($ready) { break }
}
if (-not $ready) { throw "Site access gateway did not listen on 127.0.0.1:4174. See $errorLog." }
Write-Output 'Family site access gateway is listening on 127.0.0.1:4174.'
