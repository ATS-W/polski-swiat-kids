[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
param(
    [string]$ProjectRoot
)

$ErrorActionPreference = 'Stop'
$SourceCommit = '914377f7d9d6350c61d461fd90647a74777efaab'
$Repo = 'ATS-W/polski-swiat-kids'
$ExpectedFiles = [ordered]@{
    'tools/Update-PolskiSwiat.ps1' = '7992d69379261e9bf0bd233b462a71add714a1a9'
    'tools/Telegram-Notifications.ps1' = '123731f73b2c6c4c36972e055674d4491e82165a'
}

function Write-BootstrapLog([string]$Message) {
    $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    Add-Content -LiteralPath $script:BootstrapLog -Value $line -Encoding UTF8
}

function Get-GitBlobSha1([byte[]]$ContentBytes) {
    $headerText = ('blob {0}' -f $ContentBytes.Length) + [char]0
    $headerBytes = [Text.Encoding]::ASCII.GetBytes($headerText)
    $payload = New-Object byte[] ($headerBytes.Length + $ContentBytes.Length)
    [Buffer]::BlockCopy($headerBytes, 0, $payload, 0, $headerBytes.Length)
    [Buffer]::BlockCopy($ContentBytes, 0, $payload, $headerBytes.Length, $ContentBytes.Length)
    $sha1 = [Security.Cryptography.SHA1]::Create()
    try {
        return ([BitConverter]::ToString($sha1.ComputeHash($payload))).Replace('-', '').ToLowerInvariant()
    } finally {
        $sha1.Dispose()
    }
}

if ([string]::IsNullOrWhiteSpace($ProjectRoot)) {
    $scriptCandidate = Split-Path -Parent $PSScriptRoot
    if ((Test-Path -LiteralPath (Join-Path $scriptCandidate '.git')) -and (Test-Path -LiteralPath (Join-Path $scriptCandidate 'package-lock.json'))) {
        $ProjectRoot = $scriptCandidate
    } else {
        $ProjectRoot = Join-Path $HOME 'Documents\polski-swiat-kids'
    }
}

$ProjectRoot = (Resolve-Path -LiteralPath $ProjectRoot).Path
if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot '.git'))) {
    throw 'ProjectRoot is not a Git working copy.'
}
if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot 'package-lock.json'))) {
    throw 'package-lock.json is missing; refusing to modify this folder.'
}

$remote = (& git -C $ProjectRoot remote get-url origin 2>$null | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $remote -notmatch '^(https://github\.com/ATS-W/polski-swiat-kids(\.git)?|git@github\.com:ATS-W/polski-swiat-kids(\.git)?)$') {
    throw 'The origin remote does not match ATS-W/polski-swiat-kids.'
}

$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null
$script:BootstrapLog = Join-Path $StateDir 'updater-bootstrap.log'
$lockPath = Join-Path $StateDir 'update.lock'
$lock = $null
$backupDir = $null

try {
    try {
        $lock = [IO.File]::Open($lockPath, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    } catch {
        throw 'The automatic updater is currently running. Wait for it to finish, then run this recovery script again.'
    }

    Write-BootstrapLog "Starting verified updater bootstrap from commit $SourceCommit."
    $downloaded = @{}
    $downloadTempFiles = @()

    foreach ($relativePath in $ExpectedFiles.Keys) {
        $url = "https://raw.githubusercontent.com/$Repo/$SourceCommit/$relativePath"
        $downloadPath = Join-Path $StateDir ("bootstrap-download-" + [guid]::NewGuid().ToString('N') + ".tmp")
        $downloadTempFiles += $downloadPath
        Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 30 -OutFile $downloadPath
        $contentBytes = [IO.File]::ReadAllBytes($downloadPath)
        $actualSha = Get-GitBlobSha1 $contentBytes
        $expectedSha = [string]$ExpectedFiles[$relativePath]
        if ($actualSha -ne $expectedSha) {
            throw "Integrity verification failed for $relativePath. No project files have been replaced."
        }
        $downloaded[$relativePath] = $contentBytes
        Write-BootstrapLog "Verified trusted Git blob for $relativePath."
    }

    foreach ($relativePath in $ExpectedFiles.Keys) {
        $target = Join-Path $ProjectRoot ($relativePath -replace '/', '\')
        if (-not (Test-Path -LiteralPath $target -PathType Leaf)) {
            throw "Required target file is missing: $relativePath. No project files have been replaced."
        }
    }

    $timestamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $backupDir = Join-Path $StateDir "bootstrap-backups\$timestamp"
    if (-not $PSCmdlet.ShouldProcess($ProjectRoot, 'Back up and replace only the updater and Telegram helper files')) {
        return
    }

    New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
    foreach ($relativePath in $ExpectedFiles.Keys) {
        $target = Join-Path $ProjectRoot ($relativePath -replace '/', '\')
        $backup = Join-Path $backupDir ($relativePath -replace '/', '\')
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $backup) | Out-Null
        Copy-Item -LiteralPath $target -Destination $backup -Force
    }

    try {
        foreach ($relativePath in $ExpectedFiles.Keys) {
            $target = Join-Path $ProjectRoot ($relativePath -replace '/', '\')
            $temporary = "$target.bootstrap.tmp"
            [IO.File]::WriteAllBytes($temporary, [byte[]]$downloaded[$relativePath])
            Move-Item -LiteralPath $temporary -Destination $target -Force

            $writtenBytes = [IO.File]::ReadAllBytes($target)
            if ((Get-GitBlobSha1 $writtenBytes) -ne [string]$ExpectedFiles[$relativePath]) {
                throw "Post-write integrity verification failed for $relativePath."
            }
        }
    } catch {
        foreach ($relativePath in $ExpectedFiles.Keys) {
            $backup = Join-Path $backupDir ($relativePath -replace '/', '\')
            $target = Join-Path $ProjectRoot ($relativePath -replace '/', '\')
            if (Test-Path -LiteralPath $backup -PathType Leaf) {
                Copy-Item -LiteralPath $backup -Destination $target -Force
            }
        }
        throw
    }

    $manifest = [pscustomobject]@{
        sourceCommit = $SourceCommit
        repository = $Repo
        completedAt = (Get-Date).ToString('o')
        backupDirectory = $backupDir
        files = @($ExpectedFiles.Keys)
        integrityVerified = $true
        servicesStartedOrStopped = $false
        scheduledTasksChanged = $false
        databaseTouched = $false
    }
    $manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $backupDir 'manifest.json') -Encoding UTF8
    Write-BootstrapLog "Verified updater bootstrap completed. Backups: $backupDir"
    Write-Host ''
    Write-Host 'Updater recovery files installed successfully.'
    Write-Host "Backup: $backupDir"
    Write-Host 'No services were started or stopped. No scheduled tasks or database files were changed.'
    Write-Host 'The normal updater will retry on its next scheduled cycle.'
} catch {
    try { Write-BootstrapLog "ERROR: $($_.Exception.Message)" } catch { }
    throw
} finally {
    foreach ($downloadPath in @($downloadTempFiles)) {
        if ($downloadPath -and (Test-Path -LiteralPath $downloadPath)) {
            Remove-Item -LiteralPath $downloadPath -Force -ErrorAction SilentlyContinue
        }
    }
    if ($lock) { $lock.Dispose() }
}