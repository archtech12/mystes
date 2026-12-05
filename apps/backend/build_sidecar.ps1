# Build self-contained STES backend sidecar for Windows Tauri installer
# Run from d:\user\SmartTrade\apps\backend: .\build_sidecar.ps1

$ErrorActionPreference = "Stop"

$VenvPython = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
$OutDir = Join-Path $PSScriptRoot "..\desktop\src-tauri\binaries"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$ErrorActionPreference = "Continue"
& $VenvPython -c "import PyInstaller" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Installing PyInstaller in backend .venv..."
    & $VenvPython -m pip install pyinstaller 2>&1 | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) { throw "Failed to install PyInstaller" }
}

# PyInstaller writes progress to stderr, which trips PowerShell's Stop preference.
$ErrorActionPreference = "Continue"
& $VenvPython -m PyInstaller `
    --onefile `
    --noconsole `
    --name "stes-backend-x86_64-pc-windows-msvc" `
    --distpath $OutDir `
    --add-data "alembic.ini;." `
    --add-data "alembic;alembic" `
    --hidden-import "uvicorn.logging" `
    --hidden-import "uvicorn.loops.auto" `
    --hidden-import "uvicorn.protocols.http.auto" `
    --hidden-import "uvicorn.lifespan.on" `
    sidecar_entry.py 2>&1 | ForEach-Object { Write-Host $_ }
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed with exit code $LASTEXITCODE" }
$ErrorActionPreference = "Stop"

Write-Host "Sidecar built at $OutDir\stes-backend-x86_64-pc-windows-msvc.exe"
