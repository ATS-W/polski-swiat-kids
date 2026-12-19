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


function Get-TelegramLogExcerpt {
    param(
        [Parameter(Mandatory)][string]$LogPath,
        [Parameter(Mandatory)][datetime]$EventTime,
        [int]$MaxLines = 12,
        [int]$WindowMinutes = 5
    )

    if (-not (Test-Path -LiteralPath $LogPath -PathType Leaf)) {
        return '[No local log is available for this event.]'
    }

    try {
        $lines = @(Get-Content -LiteralPath $LogPath -Tail 300 -ErrorAction Stop)
        $windowStart = $EventTime.AddMinutes(-$WindowMinutes)
        $windowEnd = $EventTime.AddMinutes(1)
        $matching = @($lines | Where-Object {
            if ($_ -match '^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})') {
                try {
                    $lineTime = [datetime]::ParseExact($Matches[1], 'yyyy-MM-dd HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
                    return ($lineTime -ge $windowStart -and $lineTime -le $windowEnd)
                } catch { return $false }
            }
            return $false
        })

        if ($matching.Count -eq 0) {
            $matching = @($lines | Select-Object -Last ([math]::Min(6, $MaxLines)))
        } elseif ($matching.Count -gt $MaxLines) {
            $matching = @($matching | Select-Object -Last $MaxLines)
        }

        $excerpt = $matching -join [Environment]::NewLine
        $excerpt = [regex]::Replace($excerpt, '(?i)bot\d{6,}:[A-Za-z0-9_-]{20,}', '[REDACTED_TELEGRAM_TOKEN]')
        $excerpt = [regex]::Replace($excerpt, '(?i)(Authorization\s*:\s*Bearer\s+)\S+', '$1[REDACTED]')
        $excerpt = [regex]::Replace($excerpt, '(?im)^.*(?:AI_PROXY_SECRET|PSK_DATA_PROXY_SECRET|BotTokenProtected).*$','[REDACTED_SECRET_SETTING]')
        if ($excerpt.Length -gt 1800) { $excerpt = $excerpt.Substring($excerpt.Length - 1800) }
        return $excerpt
    } catch {
        return '[The event log excerpt could not be read.]'
    }
}
