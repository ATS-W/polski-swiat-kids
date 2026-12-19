[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$CodePath = Join-Path (Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids') 'child-access-code.dpapi'
if (-not (Test-Path -LiteralPath $CodePath)) {
    throw 'The child access code has not been generated yet. Run Start-LeoConnectionManager.ps1 -Once first.'
}
$protected = (Get-Content -LiteralPath $CodePath -Raw).Trim()
if ([string]::IsNullOrWhiteSpace($protected)) { throw 'The protected child access code file is empty.' }
$secure = ConvertTo-SecureString -String $protected
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $code = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    Write-Host 'Leo family access code (enter this in Parents -> Leo connection settings):' -ForegroundColor Green
    Write-Host $code
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secure.Dispose()
}