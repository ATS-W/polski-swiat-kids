# Creates or rotates the family-only site access code.
[CmdletBinding()]
param([switch]$Rotate)
$ErrorActionPreference = 'Stop'
$stateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$codeFile = Join-Path $stateDir 'site-access-code.txt'
New-Item -ItemType Directory -Force -Path $stateDir | Out-Null
if ((Test-Path -LiteralPath $codeFile) -and -not $Rotate) {
    throw 'A family site access code already exists. Use -Rotate only to invalidate existing site access cookies.'
}
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $bytes = New-Object byte[] 32
    $rng.GetBytes($bytes)
    $code = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
} finally { $rng.Dispose() }
$tempFile = $codeFile + '.new'
[System.IO.File]::WriteAllText($tempFile, $code + [Environment]::NewLine, [System.Text.Encoding]::ASCII)
if ($env:OS -eq 'Windows_NT') {
    $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
    $acl = New-Object System.Security.AccessControl.FileSecurity
    $acl.SetAccessRuleProtection($true, $false)
    $acl.SetOwner($identity)
    $rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
        $identity,
        [System.Security.AccessControl.FileSystemRights]::FullControl,
        [System.Security.AccessControl.AccessControlType]::Allow
    )
    $acl.AddAccessRule($rule)
    Set-Acl -LiteralPath $tempFile -AclObject $acl
}
Move-Item -LiteralPath $tempFile -Destination $codeFile -Force
Write-Output 'Family site access code created in the protected per-user runtime directory.'
Write-Output ('Code file: ' + $codeFile)
Write-Output 'The code value was not displayed. Share it only with family members.'
