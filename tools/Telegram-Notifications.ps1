function Send-TelegramNotification([string]$Message) {
    $configPath = Join-Path $StateDir 'telegram-notifications.json'
    if (-not (Test-Path -LiteralPath $configPath)) { return $false }
    $token = $null
    try {
        $config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
        if ([string]::IsNullOrWhiteSpace($config.BotTokenProtected) -or [string]::IsNullOrWhiteSpace($config.ChatId)) { return $false }
        $secureToken = ConvertTo-SecureString -String $config.BotTokenProtected
        $tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
        try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer) }
        $payload = @{ chat_id = $config.ChatId; text = $Message; disable_web_page_preview = $true } | ConvertTo-Json -Compress
        $response = Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/sendMessage" -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 12
        if ($response.ok) { Write-Log 'Telegram notification sent.'; return $true }
        Write-Log 'Telegram notification was rejected by the Telegram API; updater continues.'
        return $false
    } catch {
        # Do not log exception text: request URLs can contain the bot token.
        Write-Log 'Telegram notification failed (network/API error); updater continues.'
        return $false
    } finally { $token = $null }
}
