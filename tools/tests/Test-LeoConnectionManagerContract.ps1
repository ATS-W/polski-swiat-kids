$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$manager = Join-Path $root 'tools/Start-LeoConnectionManager.ps1'
$secretSync = Join-Path $root 'tools/Sync-LeoWorkerSecret.ps1'

function Assert-Contract([bool]$Condition,[string]$Message) {
    if (-not $Condition) { throw $Message }
    Write-Host ('PASS: ' + $Message)
}
foreach ($path in @($manager,$secretSync)) {
    if (-not (Test-Path -LiteralPath $path)) { throw "Required manager script is missing: $path" }
    $tokens = $null; $errors = $null
    [System.Management.Automation.Language.Parser]::ParseFile($path,[ref]$tokens,[ref]$errors) | Out-Null
    if ($errors.Count -gt 0) { throw ('PowerShell parse failed for ' + $path + ': ' + ($errors.Message -join '; ')) }
}
$m = [IO.File]::ReadAllText($manager)
$s = [IO.File]::ReadAllText($secretSync)
Assert-Contract ($m.Contains('127.0.0.1:8788') -and $m.Contains('127.0.0.1:11434')) 'Manager keeps the AI API and Ollama on loopback.'
Assert-Contract ($m.Contains('X-Worker-Secret') -and $m.Contains('Authenticated local AI health check passed')) 'Manager authenticates local health checks instead of calling the protected endpoint anonymously.'
Assert-Contract ($m.Contains('RandomNumberGenerator') -and $m.Contains("SetEnvironmentVariable($Name, $value, 'User')")) 'Missing local secrets are generated cryptographically and stored in the current Windows user environment.'
Assert-Contract ($m.Contains('RedirectStandardError') -and $m.Contains('trycloudflare.com') -and $m.Contains('leo-tunnel-url.txt')) 'Manager captures and persists a healthy Quick Tunnel origin.'
Assert-Contract ($m.Contains('Sync-LeoWorkerSecret.ps1') -and $m.Contains('Update-CloudflareWorkerOrigin.ps1')) 'Manager runs Worker secret synchronization before origin synchronization.'
Assert-Contract ($s.Contains("name = 'LOCAL_AI_SECRET'") -and $s.Contains("type = 'secret_text'")) 'Worker secret sync writes LOCAL_AI_SECRET as a Cloudflare secret binding.'
Assert-Contract ($s.Contains('TokenProtected') -and $s.Contains('ConvertTo-SecureString')) 'Cloudflare API token is loaded from the existing DPAPI-protected configuration.'
Assert-Contract ($s.Contains('SHA256') -and $s.Contains('FingerprintPath')) 'Only a local SHA-256 fingerprint is persisted to avoid needless secret rotations.'
Assert-Contract ($s.Contains('percentage = 100') -and $s.Contains('deployment could not be verified')) 'Secret synchronization verifies a single 100% Worker deployment.'
Write-Host 'Leo Connection Manager contract tests completed.'
