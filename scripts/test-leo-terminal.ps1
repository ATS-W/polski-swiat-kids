[CmdletBinding()]
param([string]$BaseUrl = "http://127.0.0.1:8790", [int]$TimeoutSec = 180)
$ErrorActionPreference = "Stop"
$BaseUrl = $BaseUrl.TrimEnd("/")
$secretSecure = Read-Host "Enter the test API secret (input is hidden)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretSecure)
try { $secret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
if ([string]::IsNullOrWhiteSpace($secret)) { throw "API secret was not supplied." }
$results = [System.Collections.Generic.List[object]]::new()
try {
  $health = Invoke-RestMethod -Uri "$BaseUrl/health" -TimeoutSec 5
  if (-not $health.ok -or -not $health.modelConfigured -or -not $health.ollamaAvailable -or -not $health.proxyAuthConfigured) { throw "Test API health flags are not ready." }
  Write-Host "API health: PASS" -ForegroundColor Green
} catch { throw "Cannot use test API at $BaseUrl. Start the isolated Leo test server first. $($_.Exception.Message)" }
$cases = @(
  @{ Name="Polish course / Russian explanation"; Target="Polish"; Explain="ru"; Prompt="Explain in simple Russian what the Polish word kot means. Give one short Polish example."; Lesson="Polish beginner vocabulary"; Activity="word meaning"; Objective="Understand one common Polish noun." },
  @{ Name="Polish course / Polish explanation"; Target="Polish"; Explain="pl"; Prompt="Wyjasnij prostymi slowami, co znaczy polskie slowo kot. Podaj jeden krotki przyklad."; Lesson="Polish beginner vocabulary"; Activity="word meaning"; Objective="Understand one common Polish noun." },
  @{ Name="Polish course / English explanation"; Target="Polish"; Explain="en"; Prompt="Explain in simple English what the Polish word kot means. Give one short Polish example."; Lesson="Polish beginner vocabulary"; Activity="word meaning"; Objective="Understand one common Polish noun." },
  @{ Name="English course / Russian explanation"; Target="English"; Explain="ru"; Prompt="Explain in simple Russian what the English word cat means. Give one short English example."; Lesson="English beginner vocabulary"; Activity="word meaning"; Objective="Understand one common English noun." },
  @{ Name="English course / Polish explanation"; Target="English"; Explain="pl"; Prompt="Wyjasnij po polsku, co znaczy angielskie slowo cat. Podaj jeden krotki przyklad po angielsku."; Lesson="English beginner vocabulary"; Activity="word meaning"; Objective="Understand one common English noun." },
  @{ Name="English course / English explanation"; Target="English"; Explain="en"; Prompt="Explain the English word cat in very simple English. Give one short example sentence."; Lesson="English beginner vocabulary"; Activity="word meaning"; Objective="Understand one common English noun." }
)
foreach ($case in $cases) {
  $lessonId = if ($case.Target -eq "Polish") { "pl-pre-a1-vocabulary-01" } else { "en-pre-a1-vocabulary-01" }
  $payload = @{ schemaVersion=2; targetLanguage=$case.Target; explanationLanguage=$case.Explain; mode="explain"; stage="Pre-A1"; messages=@(@{role="user";content=$case.Prompt}); lessonContext=@{lessonId=$lessonId;title=$case.Lesson;activityType=$case.Activity;objective=$case.Objective}; learnerEvidence=@(); allowedActions=@() } | ConvertTo-Json -Depth 8
  $sw=[Diagnostics.Stopwatch]::StartNew()
  try {
    $response=Invoke-RestMethod -Method Post -Uri "$BaseUrl/api/tutor" -Headers @{"x-worker-secret"=$secret} -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec $TimeoutSec
    $sw.Stop(); $message=[string]$response.message; $checks=[System.Collections.Generic.List[string]]::new()
    if ($response.schemaVersion -ne 2) {$checks.Add("schema")}
    if ([string]::IsNullOrWhiteSpace($message)) {$checks.Add("empty reply")}
    if ($null -ne $response.suggestedAction) {$checks.Add("unexpected action")}
    $hasCyrillic=$message -match "\p{IsCyrillic}"
    if ($case.Explain -eq "ru" -and -not $hasCyrillic) {$checks.Add("expected Russian text")}
    if ($case.Explain -ne "ru" -and $hasCyrillic) {$checks.Add("Cyrillic language leak")}
    $results.Add([pscustomobject]@{Test=$case.Name;Status=$(if($checks.Count -eq 0){"PASS"}else{"FAIL"});Seconds=[math]::Round($sw.Elapsed.TotalSeconds,1);Checks=($checks -join ", ");Reply=$message})
  } catch {
    $sw.Stop(); $detail=$_.Exception.Message
    if ($_.ErrorDetails.Message) {$detail=$_.ErrorDetails.Message}
    $results.Add([pscustomobject]@{Test=$case.Name;Status="FAIL";Seconds=[math]::Round($sw.Elapsed.TotalSeconds,1);Checks=$detail;Reply=""})
  }
}
Write-Host ""
Write-Host "LEO AI TERMINAL TESTS" -ForegroundColor Cyan
$results | Select-Object Test,Status,Seconds,Checks | Format-Table -AutoSize
foreach($item in $results){if($item.Reply){Write-Host "";Write-Host "--- $($item.Test) ---" -ForegroundColor DarkCyan;Write-Host $item.Reply}}
$passed=@($results|Where-Object Status -eq "PASS").Count; $total=$results.Count
Write-Host ""
Write-Host "RESULT: $passed/$total PASSED" -ForegroundColor $(if($passed -eq $total){"Green"}else{"Yellow"})
$reportDir=Join-Path $env:TEMP "Leo-Terminal-Tests"; New-Item -ItemType Directory -Force -Path $reportDir|Out-Null
$reportPath=Join-Path $reportDir ("leo-test-"+(Get-Date -Format "yyyyMMdd-HHmmss")+".json")
$results|ConvertTo-Json -Depth 5|Set-Content -Encoding UTF8 $reportPath
Write-Host "Report saved: $reportPath"
if($passed -ne $total){exit 1}
