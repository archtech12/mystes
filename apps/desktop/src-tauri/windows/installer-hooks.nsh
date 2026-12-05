; STES 2.0 NSIS installer hooks.
; Stop the running desktop app and sidecar before copying files. Without this,
; Windows keeps stes-backend.exe locked and upgrades silently keep the old
; backend, which leaves the desktop app talking to a stale service.

!macro STES_STOP_RUNNING_PROCESSES
  nsExec::Exec 'taskkill /F /IM "stes.exe" /T'
  Pop $0
  nsExec::Exec 'taskkill /F /IM "stes-backend.exe" /T'
  Pop $0
  nsExec::Exec 'taskkill /F /IM "stes-backend-x86_64-pc-windows-msvc.exe" /T'
  Pop $0
  Sleep 800
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro STES_STOP_RUNNING_PROCESSES
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro STES_STOP_RUNNING_PROCESSES
!macroend
