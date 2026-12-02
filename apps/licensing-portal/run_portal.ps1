# Start Nurix Solution STES 2.0 Licensing Portal on http://localhost:8100
$ErrorActionPreference = "Stop"
$PythonExe = Join-Path $PSScriptRoot "..\backend\.venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    throw "Backend Python venv not found at $PythonExe"
}
Set-Location $PSScriptRoot
Write-Host "Starting Nurix Solution Licensing Portal at http://localhost:8100 ..."
& $PythonExe -m uvicorn main:app --host 0.0.0.0 --port 8100 --reload
