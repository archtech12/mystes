@echo off
cd /d "%~dp0"
echo Starting Nurix Solutions Website ^& Licensing Portal...
echo.
echo   Company Website : http://localhost:8100/
echo   Customer Portal : http://localhost:8100/portal
echo   Admin Portal    : http://localhost:8100/admin  (Passkey: nurix-admin-2026)
echo.
start /b cmd /c "timeout /t 3 /nobreak >nul && start "" "http://localhost:8100/admin""
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run_portal.ps1"
pause
