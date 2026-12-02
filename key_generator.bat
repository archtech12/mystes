@echo off
setlocal
cd /d "%~dp0"

set "PYTHON=%~dp0.venv-build\Scripts\python.exe"
set "PRIVATE_KEY=%~dp0..\vendor-keys\smartschool-signing-key.pem"
set "MACHINE="
set "EXPIRES="
set "DURATION="
set "EDITION="

echo SmartSchool Manager - Offline License Key Generator
echo ==================================================
echo.

if not exist "%PYTHON%" (
    if exist "%~dp0.venv\Scripts\python.exe" (
        set "PYTHON=%~dp0.venv\Scripts\python.exe"
    ) else (
        echo Virtual environment not found:
        echo   "%PYTHON%"
        echo Create it and install the project's dependencies first.
        pause
        exit /b 1
    )
)

if not exist "%PRIVATE_KEY%" (
    echo Vendor signing key not found:
    echo   "%PRIVATE_KEY%"
    echo Restore the signing key from its secure backup. Do not put it in the app or installer.
    pause
    exit /b 1
)

set /p "MACHINE=Enter the customer's machine code: "
if not defined MACHINE (
    echo Machine code is required.
    pause
    exit /b 1
)

echo.
choice /c 12345 /m "Select validity: 1=1 month, 2=3 months, 3=1 year, 4=Lifetime, 5=Custom date"
if errorlevel 5 goto custom_expiry
if errorlevel 4 goto lifetime
if errorlevel 3 goto one_year
if errorlevel 2 goto three_months
set "DURATION=1-month"
goto validity_selected

:lifetime
set "DURATION=lifetime"
goto validity_selected

:one_year
set "DURATION=1-year"
goto validity_selected

:three_months
set "DURATION=3-months"
goto validity_selected

:custom_expiry
set /p "EXPIRES=Enter custom expiry date YYYY-MM-DD: "
if not defined EXPIRES (
    echo A custom expiry date is required for this option.
    pause
    exit /b 1
)

:validity_selected
echo.
choice /c SP /m "Choose edition: Standard (S) or Professional (P)"
if errorlevel 2 (set "EDITION=professional") else set "EDITION=standard"

echo.
echo Generating offline activation key...
if defined EXPIRES (
    "%PYTHON%" tools\license_keygen.py issue --private-key "%PRIVATE_KEY%" --machine "%MACHINE%" --expires "%EXPIRES%" --edition "%EDITION%"
) else (
    "%PYTHON%" tools\license_keygen.py issue --private-key "%PRIVATE_KEY%" --machine "%MACHINE%" --duration "%DURATION%" --edition "%EDITION%"
)

if errorlevel 1 (
    echo.
    echo Key generation failed. Check the machine code and expiry date.
    pause
    exit /b 1
)

echo.
echo Give the generated key to the matching customer. Keep the signing key secret.
pause
exit /b 0
