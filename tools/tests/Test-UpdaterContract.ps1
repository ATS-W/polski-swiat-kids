$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$updaterPath = Join-Path $root 'tools/Update-PolskiSwiat.ps1'
$source = Get-Content -LiteralPath $updaterPath -Raw
$tokens = $null
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($updaterPath, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) { $parseErrors | ForEach-Object { Write-Error $_.Message }; throw 'Updater syntax validation failed.' }

function Assert-Contract([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw "Updater test failed: $Message" }
    Write-Host "PASS: $Message"
}
function Get-FunctionSource([string]$Name) {
    $node = $ast.Find({ param($item) $item -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $item.Name -eq $Name }, $true)
    if (-not $node) { throw "Required updater function is missing: $Name" }
    return $node.Extent.Text
}

$previewDiscoverySource = Get-FunctionSource 'Get-PublicPreviewProcesses'
Assert-Contract ($previewDiscoverySource.Contains('Get-CimInstance Win32_Process') -and $previewDiscoverySource.Contains('[regex]::Escape($viteEntryPoint)')) 'Vite Preview discovery uses the project-specific process command line.'
Assert-Contract (-not $previewDiscoverySource.Contains('if ($listenerIds.Count -eq 0) { return @() }')) 'Vite Preview discovery does not rely exclusively on port-listener visibility.'
Assert-Contract ($source.Contains('Vite Preview discovery: process matches') -and $source.Contains('No project Vite Preview process detected during preflight.')) 'Updater logs process and listener discovery results before dependency installation.'
Assert-Contract ($source.Contains('Stop-PublicPreview -RootProcesses $previewProcesses')) 'Updater passes the exact preflight-detected Vite processes into the stop routine.'
Assert-Contract ($source.Contains('Vite Preview processes remain before npm ci; refusing dependency installation.')) 'Updater performs a final fail-closed Vite process check immediately before npm ci.'


$stopMarker = $source.IndexOf('# Service discovery and shutdown are part of the transaction.')
$firstStop = $source.IndexOf('Stop-LeoApi', $stopMarker)
$transactionCatch = $source.IndexOf('} catch {', $firstStop)
$rollbackHelper = $source.IndexOf('function Invoke-UpdateRollback')
$rollbackReset = $source.IndexOf('Invoke-Git @(''reset'', ''--hard'', $OldSha)', $rollbackHelper)
Assert-Contract ($stopMarker -ge 0 -and $firstStop -gt $stopMarker -and $transactionCatch -gt $firstStop -and $rollbackHelper -gt 0 -and $rollbackReset -gt $rollbackHelper) 'Service shutdown is guarded and rollback is isolated in a testable routine.'
Assert-Contract ($source -match '\$mergeAttempted = \$false' -and $source -match 'if \(\$MergeAttempted\)') 'Rollback only resets Git when an update merge was attempted.'
Assert-Contract ($source -match '\$buildRestored = \$gitRestored -and -not \$DependenciesTouched') 'A build is considered usable only when the previous Git revision is restored.'
Assert-Contract ($source -match 'if \(\$gitRestored -and \$buildRestored\)') 'Services restart only after source and build recovery are verified.'

# Load functions only. The updater entry point is never dot-sourced.
foreach ($name in @('Stop-LeoApi', 'Get-PublicPreviewProcessTree', 'Stop-PublicPreview', 'Start-PublicWebsite', 'Invoke-UpdateRollback')) {
    Invoke-Expression (Get-FunctionSource $name)
}
function Write-Log([string]$Message) { }
function Start-Sleep { param([int]$Seconds, [int]$Milliseconds) }
$script:LeoRunning = $false
$script:PreviewRunning = $false
$script:NeverStop = $false
$script:Clock = [datetime]'2026-01-01T00:00:00Z'
function Get-LeoApiProcesses { if ($script:LeoRunning) { return @([pscustomobject]@{ ProcessId = 8123 }) }; return @() }
function Get-PublicPreviewProcesses { if ($script:PreviewRunning) { return @([pscustomobject]@{ ProcessId = 9123 }) }; return @() }
function Stop-Process {
    param([int]$Id, [switch]$Force, [string]$ErrorAction)
    if (-not $script:NeverStop) {
        if ($Id -eq 8123) { $script:LeoRunning = $false }
        if ($Id -eq 9123) { $script:PreviewRunning = $false }
    }
}
function Get-Date { $script:Clock = $script:Clock.AddSeconds(21); return $script:Clock }

$script:LeoRunning = $true
Stop-LeoApi
Assert-Contract (-not $script:LeoRunning) 'Leo API stop succeeds when the process exits.'
$script:LeoRunning = $true
$script:NeverStop = $true
$threw = $false
try { Stop-LeoApi } catch { $threw = $_.Exception.Message -match 'did not stop within 20 seconds' }
Assert-Contract $threw 'Leo API stop fails explicitly when the process remains alive.'
$script:NeverStop = $false

# Preview shutdown is exercised below with a mocked CIM process tree so
# parent and descendant lifetimes can be asserted independently.

# The preview listener can exit while a child process (for example esbuild.exe)
# remains alive. Track and stop the complete process tree.
$script:MockProcessTree = @(
    [pscustomobject]@{ ProcessId = 9123; ParentProcessId = 1; Name = 'node.exe' },
    [pscustomobject]@{ ProcessId = 15084; ParentProcessId = 9123; Name = 'esbuild.exe' },
    [pscustomobject]@{ ProcessId = 15085; ParentProcessId = 15084; Name = 'helper.exe' }
)
$script:StoppedProcessIds = @()
$script:StubbornProcessId = 0
function Get-PublicPreviewProcesses {
    return @($script:MockProcessTree | Where-Object { $_.ProcessId -eq 9123 })
}
function Get-CimInstance {
    param([string]$ClassName, [string]$Filter)
    return @($script:MockProcessTree)
}
function Stop-Process {
    param([int]$Id, [switch]$Force, [string]$ErrorAction)
    $script:StoppedProcessIds += $Id
    if ($Id -ne $script:StubbornProcessId) {
        $script:MockProcessTree = @($script:MockProcessTree | Where-Object { $_.ProcessId -ne $Id })
    }
}
$tree = @(Get-PublicPreviewProcessTree)
Assert-Contract (($tree.ProcessId -join ',') -eq '15085,15084,9123') 'Preview process discovery includes nested descendants in child-first order.'
Stop-PublicPreview
Assert-Contract (($script:StoppedProcessIds -join ',') -eq '15085,15084,9123' -and $script:MockProcessTree.Count -eq 0) 'Preview shutdown stops nested descendants before the Vite parent and verifies every PID.'

# Simulate Vite exiting while esbuild remains locked/alive: shutdown must fail closed.
$script:MockProcessTree = @(
    [pscustomobject]@{ ProcessId = 9123; ParentProcessId = 1; Name = 'node.exe' },
    [pscustomobject]@{ ProcessId = 15084; ParentProcessId = 9123; Name = 'esbuild.exe' }
)
$script:StoppedProcessIds = @()
$script:StubbornProcessId = 15084
$threw = $false
try { Stop-PublicPreview } catch {
    $threw = $_.Exception.Message -match '15084' -and $_.Exception.Message -match 'refusing to run npm ci'
}
Assert-Contract ($threw -and $script:MockProcessTree.Count -eq 1 -and $script:MockProcessTree[0].ProcessId -eq 15084) 'A surviving esbuild child is detected after Vite exits and blocks dependency installation.'
$script:StubbornProcessId = 0

$script:ProjectRoot = $root
$script:StateDir = $env:TEMP
$script:WebCalls = @()
$script:FailAsset = $false
function Test-Path { param([string]$LiteralPath) return $true }
function Get-Content { param([string]$LiteralPath, [switch]$Raw) return '<script src="/assets/app.js"></script><link href="/assets/app.css" rel="stylesheet">' }
function Start-Process { param($FilePath, $WorkingDirectory, $WindowStyle, $ArgumentList, $RedirectStandardOutput, $RedirectStandardError) }
function Invoke-WebRequest {
    param([string]$Uri, [switch]$UseBasicParsing, [int]$TimeoutSec)
    $script:WebCalls += $Uri
    if ($script:FailAsset -and $Uri -match '\.css$') { throw 'Mock missing CSS asset' }
    return [pscustomobject]@{ StatusCode = 200 }
}
$script:PreviewRunning = $false
Start-PublicWebsite
Assert-Contract ($script:WebCalls.Count -eq 3) 'Website recovery checks index plus every referenced JS/CSS asset.'
$script:WebCalls = @()
$script:FailAsset = $true
$threw = $false
try { Start-PublicWebsite } catch { $threw = $true }
Assert-Contract $threw 'Website recovery rejects a missing production asset.'

# Replace side-effecting commands with deterministic mocks for full rollback-flow tests.
$script:GitCalls = @()
$script:NpmCalls = @()
$script:GitResetFails = $false
$script:NpmCiExit = 0
$script:NpmBuildExit = 0
$script:FailStopApi = $false
$script:FailStopPreview = $false
$script:FailStartApi = $false
$script:FailStartWebsite = $false
$script:ApiStartCalls = 0
$script:WebsiteStartCalls = 0
$script:GitHead = 'old-sha'
function Stop-LeoApi { if ($script:FailStopApi) { throw 'mock API stop failure' } }
function Stop-PublicPreview { if ($script:FailStopPreview) { throw 'mock preview stop failure' } }
function Start-LeoApi { $script:ApiStartCalls++; if ($script:FailStartApi) { throw 'mock API start failure' } }
function Start-PublicWebsite { $script:WebsiteStartCalls++; if ($script:FailStartWebsite) { throw 'mock website start failure' } }
function Invoke-Git {
    param([string[]]$GitArgs)
    $script:GitCalls += ,($GitArgs -join ' ')
    if ($script:GitResetFails -and $GitArgs[0] -eq 'reset') { throw 'mock git reset failure' }
}
function git { $global:LASTEXITCODE = 0; return $script:GitHead }
function npm.cmd {
    $script:NpmCalls += ,($args -join ' ')
    if ($args[0] -eq 'ci') { $global:LASTEXITCODE = $script:NpmCiExit }
    elseif ($args[0] -eq 'run') { $global:LASTEXITCODE = $script:NpmBuildExit }
    else { $global:LASTEXITCODE = 1 }
    Write-Output 'mock npm command output'
}
function Reset-Mocks {
    $script:GitCalls = @(); $script:NpmCalls = @()
    $script:GitResetFails = $false; $script:NpmCiExit = 0; $script:NpmBuildExit = 0
    $script:FailStopApi = $false; $script:FailStopPreview = $false
    $script:FailStartApi = $false; $script:FailStartWebsite = $false
    $script:ApiStartCalls = 0; $script:WebsiteStartCalls = 0
    $script:GitHead = 'old-sha'
}

# Failure before merge: verify old HEAD and restore both previously running services without npm.
Reset-Mocks
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$false -DependenciesTouched:$false -ApiWasRunning:$true -PreviewWasRunning:$true
Assert-Contract ($r.Outcome -eq 'verified' -and $script:GitCalls.Count -eq 0 -and $script:NpmCalls.Count -eq 0 -and $script:ApiStartCalls -eq 1 -and $script:WebsiteStartCalls -eq 1) 'Pre-merge failure verifies unchanged source and restores both services without npm.'

# npm ci failure: reset Git, report incomplete rollback, and do not restart services.
Reset-Mocks
$script:NpmCiExit = 1
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$true -DependenciesTouched:$true -ApiWasRunning:$true -PreviewWasRunning:$true
Assert-Contract ($r.Outcome -eq 'failed' -and $script:GitCalls.Count -eq 1 -and $script:NpmCalls.Count -eq 1 -and $script:ApiStartCalls -eq 0 -and $script:WebsiteStartCalls -eq 0) 'npm ci failure is reported and services are not restarted on unverified dependencies.'

# Production build failure after successful npm ci.
Reset-Mocks
$script:NpmBuildExit = 1
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$true -DependenciesTouched:$true -ApiWasRunning:$false -PreviewWasRunning:$false
Assert-Contract ($r -is [pscustomobject] -and $r.Outcome -eq 'failed' -and $script:NpmCalls.Count -eq 2 -and -not $r.BuildRestored) 'Build failure leaves rollback unverified and npm output does not corrupt the structured result.'

# API restart failure must not prevent the independent website recovery attempt.
Reset-Mocks
$script:FailStartApi = $true
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$false -DependenciesTouched:$false -ApiWasRunning:$true -PreviewWasRunning:$true
Assert-Contract ($r.Outcome -eq 'failed' -and $script:ApiStartCalls -eq 1 -and $script:WebsiteStartCalls -eq 1) 'API restart failure is recorded while website recovery is still attempted.'

# Website restart failure is independently recorded after API recovery succeeds.
Reset-Mocks
$script:FailStartWebsite = $true
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$false -DependenciesTouched:$false -ApiWasRunning:$true -PreviewWasRunning:$true
Assert-Contract ($r.Outcome -eq 'failed' -and $script:ApiStartCalls -eq 1 -and $script:WebsiteStartCalls -eq 1) 'Website restart failure is reported independently.'

# A failed service stop blocks npm recovery and service restart when dependencies may be damaged.
Reset-Mocks
$script:FailStopApi = $true
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$true -DependenciesTouched:$true -ApiWasRunning:$true -PreviewWasRunning:$false
Assert-Contract ($r.Outcome -eq 'failed' -and $script:NpmCalls.Count -eq 0 -and $script:ApiStartCalls -eq 0) 'Failed API shutdown prevents npm recovery and restart on potentially damaged dependencies.'

# A failed Vite Preview stop must also block dependency recovery and service restart.
Reset-Mocks
$script:FailStopPreview = $true
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$true -DependenciesTouched:$true -ApiWasRunning:$false -PreviewWasRunning:$true
Assert-Contract ($r.Outcome -eq 'failed' -and $r.GitRestored -and -not $r.BuildRestored -and $script:NpmCalls.Count -eq 0 -and $script:WebsiteStartCalls -eq 0) 'Failed Vite Preview shutdown prevents npm recovery and website restart when dependencies may be damaged.'

# Git reset failure prevents all service restarts.
Reset-Mocks
$script:GitResetFails = $true
$r = Invoke-UpdateRollback -OldSha 'old-sha' -MergeAttempted:$true -DependenciesTouched:$false -ApiWasRunning:$true -PreviewWasRunning:$true
Assert-Contract ($r.Outcome -eq 'failed' -and -not $r.GitRestored -and $script:ApiStartCalls -eq 0 -and $script:WebsiteStartCalls -eq 0) 'Git restore failure prevents services from starting against an unverified source revision.'

Assert-Contract ($source.Contains('Get-TelegramLogExcerpt -LogPath $LogFile') -and $source.Contains('Recent log excerpt')) 'Updater includes a short time-filtered log excerpt in its failure message.'
$fetchPosition = $source.IndexOf("Invoke-Git @('fetch', '--prune', 'origin')")
$statusPosition = $source.IndexOf("git status --porcelain --untracked-files=all")
Assert-Contract ($fetchPosition -ge 0 -and $statusPosition -gt $fetchPosition) 'Updater fetches trusted origin/main before evaluating the working tree.'
Assert-Contract ($source.Contains('$updaterRefreshResidue') -and $source.Contains('$telegramHelperRefreshResidue') -and $source.Contains('$refreshResidueValid')) 'Updater recognizes only exact trusted updater and Telegram helper refresh residue.'
$restorePosition = $source.IndexOf('$restoreArgs = @(''restore'', ''--source=HEAD'', ''--worktree'', ''--'')')
$mergePosition = $source.IndexOf("Invoke-Git @('merge', '--ff-only',")
Assert-Contract ($restorePosition -gt 0 -and $mergePosition -gt $restorePosition) 'Trusted updater and Telegram helper residue is restored before the fast-forward merge.'
Assert-Contract ($source.Contains('Telegram-Notifications.remote.ps1') -and $source.Contains('Loaded Telegram notification helper from fetched origin/main.')) 'Updater loads the latest trusted Telegram helper before changing source or services.'
$helperLoadPosition = $source.IndexOf('Loaded Telegram notification helper from fetched origin/main.')
$preflightPosition = $source.IndexOf('$apiWasRunning = (Get-LeoApiProcesses).Count -gt 0')
Assert-Contract ($helperLoadPosition -gt 0 -and $helperLoadPosition -lt $preflightPosition) 'Telegram helper is loaded before service-secret preflight can fail.'
$telegramHelperPath = Join-Path $root 'tools/Telegram-Notifications.ps1'
$telegramHelper = [IO.File]::ReadAllText($telegramHelperPath)
Assert-Contract ($telegramHelper.IndexOf('function Get-TelegramLogExcerpt', [StringComparison]::OrdinalIgnoreCase) -ge 0) 'Time-filtered Telegram log excerpt helper is present.'
Assert-Contract ($telegramHelper.IndexOf('sendDocument', [StringComparison]::OrdinalIgnoreCase) -lt 0 -and $telegramHelper.IndexOf('Get-TelegramLogExcerpt', [StringComparison]::OrdinalIgnoreCase) -ge 0) 'Telegram helper does not upload log documents.'
Assert-Contract ($telegramHelper.IndexOf('MaxLines = 12', [StringComparison]::Ordinal) -ge 0 -and $telegramHelper.IndexOf('WindowMinutes = 5', [StringComparison]::Ordinal) -ge 0) 'Telegram excerpts are limited by event time and line count.'
Assert-Contract ($telegramHelper.IndexOf('REDACTED_TELEGRAM_TOKEN', [StringComparison]::Ordinal) -ge 0 -and $telegramHelper.IndexOf('REDACTED_SECRET_SETTING', [StringComparison]::Ordinal) -ge 0) 'Log excerpts redact recognizable credentials before sending.'
Assert-Contract ($telegramHelper.IndexOf('sendDocument', [StringComparison]::OrdinalIgnoreCase) -lt 0) 'Telegram helper contains no document-upload endpoint.'


$bootstrapPath = Join-Path $root 'tools/Bootstrap-Updater.ps1'
$bootstrapSource = [IO.File]::ReadAllText($bootstrapPath)
$bootstrapTokens = $null
$bootstrapParseErrors = $null
[void][System.Management.Automation.Language.Parser]::ParseFile($bootstrapPath, [ref]$bootstrapTokens, [ref]$bootstrapParseErrors)
Assert-Contract ($bootstrapParseErrors.Count -eq 0) 'One-time bootstrap script passes the PowerShell parser.'
Assert-Contract ($bootstrapSource.Contains('Get-GitBlobSha1') -and $bootstrapSource.Contains('ExpectedFiles')) 'Bootstrap verifies exact trusted Git blob hashes before writing.'
Assert-Contract ($bootstrapSource.Contains('bootstrap-backups') -and $bootstrapSource.Contains('Copy-Item -LiteralPath $target -Destination $backup')) 'Bootstrap creates local backups before replacing either file.'
Assert-Contract ($bootstrapSource.Contains('update.lock') -and $bootstrapSource.Contains('FileShare]::None')) 'Bootstrap refuses to overlap a running updater.'
Assert-Contract ($bootstrapSource.Contains('servicesStartedOrStopped = $false') -and $bootstrapSource.Contains('scheduledTasksChanged = $false') -and $bootstrapSource.Contains('databaseTouched = $false')) 'Bootstrap explicitly leaves services, scheduled tasks, and database untouched.'
Assert-Contract ($bootstrapSource.Contains('servicesStartedOrStopped') -and $bootstrapSource.Contains('No project files have been replaced')) 'Bootstrap verifies downloads before replacing project files.'



# Cloudflare origin sync: validate the new version-aware update contract.
$originSyncPath = Join-Path $root 'tools/Update-CloudflareWorkerOrigin.ps1'
$originSource = [IO.File]::ReadAllText($originSyncPath)
$originTokens = $null
$originParseErrors = $null
$originAst = [System.Management.Automation.Language.Parser]::ParseFile($originSyncPath, [ref]$originTokens, [ref]$originParseErrors)
Assert-Contract ($originParseErrors.Count -eq 0) 'Cloudflare origin synchronizer passes the PowerShell parser.'

function Get-OriginFunctionSource([string]$Name) {
    $node = $originAst.Find({ param($item) $item -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $item.Name -eq $Name }, $true)
    if (-not $node) { throw "Required Cloudflare sync function is missing: $Name" }
    return $node.Extent.Text
}

Invoke-Expression (Get-OriginFunctionSource 'Assert-CloudflareDeploymentBaseline')
Invoke-Expression (Get-OriginFunctionSource 'Get-OtherBindingsFingerprint')
$validDeployment = [pscustomobject]@{
    versions = @([pscustomobject]@{ version_id = 'deployed-version'; percentage = 100 })
}
Assert-Contract (Assert-CloudflareDeploymentBaseline -LatestVersionId 'deployed-version' -Deployment $validDeployment) 'Cloudflare sync accepts the exact single-version 100% deployment baseline.'

$invalidDeployments = @(
    [pscustomobject]@{ name = 'missing deployment'; latestId = 'deployed-version'; value = $null },
    [pscustomobject]@{ name = 'gradual deployment'; latestId = 'deployed-version'; value = [pscustomobject]@{ versions = @(
        [pscustomobject]@{ version_id = 'deployed-version'; percentage = 80 },
        [pscustomobject]@{ version_id = 'other-version'; percentage = 20 }
    ) } },
    [pscustomobject]@{ name = 'partial traffic'; latestId = 'deployed-version'; value = [pscustomobject]@{ versions = @(
        [pscustomobject]@{ version_id = 'deployed-version'; percentage = 99 }
    ) } },
    [pscustomobject]@{ name = 'newer upload not deployed'; latestId = 'latest-version'; value = [pscustomobject]@{ versions = @(
        [pscustomobject]@{ version_id = 'deployed-version'; percentage = 100 }
    ) } }
)
foreach ($case in $invalidDeployments) {
    $threw = $false
    try {
        Assert-CloudflareDeploymentBaseline -LatestVersionId $case.latestId -Deployment $case.value | Out-Null
    } catch { $threw = $true }
    Assert-Contract $threw ("Cloudflare sync refuses an unsafe baseline: " + $case.name)
}

$beforeBindings = @(
    [pscustomobject]@{ name = 'LOCAL_AI_ORIGIN'; type = 'plain_text'; text = 'https://old.trycloudflare.com' },
    [pscustomobject]@{ name = 'LOCAL_AI_SECRET'; type = 'secret_text' },
    [pscustomobject]@{ name = 'FEATURE_FLAG'; type = 'plain_text'; text = 'enabled' }
)
$afterBindings = @(
    [pscustomobject]@{ name = 'LOCAL_AI_ORIGIN'; type = 'plain_text'; text = 'https://new.trycloudflare.com' },
    [pscustomobject]@{ name = 'LOCAL_AI_SECRET'; type = 'secret_text' },
    [pscustomobject]@{ name = 'FEATURE_FLAG'; type = 'plain_text'; text = 'enabled' }
)
Assert-Contract ((Get-OtherBindingsFingerprint $beforeBindings) -eq (Get-OtherBindingsFingerprint $afterBindings)) 'Cloudflare binding verification ignores only LOCAL_AI_ORIGIN and retains the secret binding descriptor.'
$changedBindings = @(
    [pscustomobject]@{ name = 'LOCAL_AI_ORIGIN'; type = 'plain_text'; text = 'https://new.trycloudflare.com' },
    [pscustomobject]@{ name = 'LOCAL_AI_SECRET'; type = 'plain_text'; text = 'unexpected' },
    [pscustomobject]@{ name = 'FEATURE_FLAG'; type = 'plain_text'; text = 'enabled' }
)
Assert-Contract ((Get-OtherBindingsFingerprint $beforeBindings) -ne (Get-OtherBindingsFingerprint $changedBindings)) 'Cloudflare binding verification detects an unexpected change to a non-origin binding.'

$baselineGuardPosition = $originSource.IndexOf('Assert-CloudflareDeploymentBaseline')
$patchPosition = $originSource.IndexOf("'/versions/latest?deploy=true'")
Assert-Contract ($baselineGuardPosition -gt 0 -and $patchPosition -gt $baselineGuardPosition) 'Cloudflare deployment baseline is validated before the version PATCH.'
Assert-Contract ($originSource.Contains('env = [ordered]@{') -and $originSource.Contains('LOCAL_AI_ORIGIN = [ordered]@{')) 'Cloudflare version patch changes only the LOCAL_AI_ORIGIN environment entry.'
Assert-Contract ($originSource.Contains('proxyAuthConfigured') -and $originSource.Contains('dataProxyAuthConfigured')) 'Cloudflare sync requires both Leo proxy authentication health checks.'
Assert-Contract ($originSource.Contains('deploy=true') -and $originSource.Contains('active 100% deployment could not be verified')) 'Cloudflare sync verifies the resulting deployment after creating the new version.'
Assert-Contract (-not $originSource.Contains('/settings')) 'Cloudflare sync does not use the legacy Script Settings endpoint.'

Write-Host 'Updater mocked recovery scenario suite completed.'
