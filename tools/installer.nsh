; The listener holds its files open: ask Windows to end our own two programs before files are replaced or removed.
!macro customInit
  nsExec::Exec `powershell -NoProfile -Command "Get-Process listener,'Jarvis Welcome' -ErrorAction SilentlyContinue | Where-Object { $$_.Path -like '$INSTDIR\*' } | Stop-Process -Force"`
!macroend
!macro customUnInstall
  nsExec::Exec `powershell -NoProfile -Command "Get-Process listener,'Jarvis Welcome' -ErrorAction SilentlyContinue | Where-Object { $$_.Path -like '$INSTDIR\*' } | Stop-Process -Force"`
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Jarvis Welcome"
  ${endIf}
!macroend
