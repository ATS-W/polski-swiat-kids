Option Explicit

' Launch the periodic data-server health check without creating a visible
' PowerShell console window in the interactive user session.
Dim shell, fso, scriptPath, command, powershellPath
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

If WScript.Arguments.Count <> 1 Then
    WScript.Quit 2
End If

scriptPath = fso.GetAbsolutePathName(WScript.Arguments(0))
If Not fso.FileExists(scriptPath) Then
    WScript.Quit 3
End If

powershellPath = shell.ExpandEnvironmentStrings("%SystemRoot%") & "\System32\WindowsPowerShell\v1.0\powershell.exe"
command = """" & powershellPath & """ -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & scriptPath & """"

' WindowStyle 0 = hidden; wait=False lets Task Scheduler manage the wrapper
' lifetime without displaying a console window.
shell.Run command, 0, False
