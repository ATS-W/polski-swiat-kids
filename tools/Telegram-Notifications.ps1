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


function Send-TelegramLogReport {
    param(
        [Parameter(Mandatory)][string]$LogPath,
        [string]$Caption = 'Automatic updater diagnostic log.'
    )

    $configPath = Join-Path $StateDir 'telegram-notifications.json'
    if (-not (Test-Path -LiteralPath $configPath) -or -not (Test-Path -LiteralPath $LogPath)) { return $false }

    $token = $null
    $tokenPointer = [IntPtr]::Zero
    $client = $null
    $multipart = $null
    $fileContent = $null
    $response = $null
    try {
        $config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
        if ([string]::IsNullOrWhiteSpace($config.BotTokenProtected) -or [string]::IsNullOrWhiteSpace($config.ChatId)) { return $false }

        $secureToken = ConvertTo-SecureString -String $config.BotTokenProtected
        $tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
        $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer)

        # Send only the most recent 200,000 characters to keep reports bounded.
        # Remove recognizable credentials before any log content leaves this PC.
        $logText = [IO.File]::ReadAllText($LogPath)
        if ($logText.Length -gt 200000) {
            $logText = '[Earlier log content omitted; latest 200,000 characters follow.]' + [Environment]::NewLine + $logText.Substring($logText.Length - 200000)
        }
        $logText = [regex]::Replace($logText, '(?i)bot\d{6,}:[A-Za-z0-9_-]{20,}', '[REDACTED_TELEGRAM_TOKEN]')
        $logText = [regex]::Replace($logText, '(?i)(Authorization\s*:\s*Bearer\s+)\S+', '$1[REDACTED]')
        $logText = [regex]::Replace($logText, '(?im)^.*(?:AI_PROXY_SECRET|PSK_DATA_PROXY_SECRET|BotTokenProtected).*$','[REDACTED_SECRET_SETTING]')

        Add-Type -AssemblyName System.Net.Http
        $client = [System.Net.Http.HttpClient]::new()
        $client.Timeout = [TimeSpan]::FromSeconds(20)
        $multipart = [System.Net.Http.MultipartFormDataContent]::new()
        [void]$multipart.Add([System.Net.Http.StringContent]::new([string]$config.ChatId), 'chat_id')
        $safeCaption = if ($Caption.Length -gt 900) { $Caption.Substring(0, 900) } else { $Caption }
        [void]$multipart.Add([System.Net.Http.StringContent]::new($safeCaption), 'caption')

        $bytes = [Text.Encoding]::UTF8.GetBytes($logText)
        $fileContent = [System.Net.Http.ByteArrayContent]::new($bytes)
        $fileContent.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::new('text/plain')
        [void]$multipart.Add($fileContent, 'document', 'auto-update-report.log')

        $uri = "https://api.telegram.org/bot$token/sendDocument"
        $response = $client.PostAsync($uri, $multipart).GetAwaiter().GetResult()
        $responseText = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        $telegramResult = $responseText | ConvertFrom-Json
        if ($response.IsSuccessStatusCode -and $telegramResult.ok) {
            Write-Log 'Telegram diagnostic log report sent.'
            return $true
        }

        Write-Log 'Telegram diagnostic log report was rejected; updater continues.'
        return $false
    } catch {
        # Never log exception text here: HTTP exceptions can contain the bot-token URL.
        Write-Log 'Telegram diagnostic log report failed (network/API error); updater continues.'
        return $false
    } finally {
        if ($tokenPointer -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer)
        }
        if ($fileContent) { $fileContent.Dispose() }
        if ($multipart) { $multipart.Dispose() }
        if ($response) { $response.Dispose() }
        if ($client) { $client.Dispose() }
        $token = $null
    }
}
