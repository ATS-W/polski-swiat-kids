$TaskName = 'PolskiSwiatKids-AutoUpdate'
$task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($task) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host 'Automatic updates have been disabled.'
} else {
    Write-Host 'The automatic update task was not installed.'
}
Write-Host 'The project files and backups were not deleted.'
