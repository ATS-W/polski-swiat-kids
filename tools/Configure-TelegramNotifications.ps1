[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$StateDir = Join-Path $env:LOCALAPPDATA 'PolskiSwiatKids'
$configPath = Join-Path $StateDir 'telegram-notifications.json'
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null
Write-Host ''
Write-Host 'Polski Swiat Kids - Telegram notifications' -ForegroundColor Cyan
Write-Host '1. Create a bot with @BotFather in Telegram.'
Write-Host '2. Copy its token. Keep the token private.'
Write-Host '3. Open your new bot and press Start (or send /start).'
Write-Host ''
$secureToken = Read-Host 'Paste the Telegram bot token' -AsSecureString
if ($secureToken.Length -lt 20) { throw 'The token looks too short. Nothing was saved.' }
$tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
$token = $null
try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer)
    $me = Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/getMe" -TimeoutSec 15
    if (-not $me.ok) { throw 'Telegram did not validate this bot token.' }
    $updates = Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/getUpdates?limit=100" -TimeoutSec 15
    if (-not $updates.ok) { throw 'Telegram could not read bot updates.' }
    $privateMessages = @($updates.result | Where-Object { $_.message -and $_.message.chat.type -eq 'private' -and $_.message.text })
    if ($privateMessages.Count -eq 0) { throw 'No private chat was found. Open your bot, press Start or send /start, then run this setup again.' }
    $chatId = [string]$privateMessages[-1].message.chat.id
    $protectedToken = $secureToken | ConvertFrom-SecureString
    $config = [ordered]@{ Version = 1; BotTokenProtected = $protectedToken; ChatId = $chatId; ConfiguredAt = (Get-Date).ToString('o') }
    Set-Content -LiteralPath $configPath -Value ($config | ConvertTo-Json) -Encoding UTF8
    $testPayload = @{ chat_id = $chatId; text = 'Polski Swiat Kids: Telegram notifications are connected. Automatic update reports are ready.'; disable_web_page_preview = $true } | ConvertTo-Json -Compress
    $sent = Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/sendMessage" -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($testPayload)) -TimeoutSec 15
    if (-not $sent.ok) { throw 'The test message was not accepted by Telegram. Check the local setup and try again.' }
    Write-Host ''
    Write-Host 'Telegram notifications configured. A test message was sent.' -ForegroundColor Green
    Write-Host 'The bot token is encrypted for this Windows user and is not stored in the repository.'
    Write-Host "Local configuration: $configPath"
} catch {
    Write-Error $_.Exception.Message
    exit 1
} finally {
    if ($tokenPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer) }
    $token = $null
}
