@echo off
setlocal
cd /d "%~dp0"

echo.
echo === Moraya Frontend - F0 Setup ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js was not found.
  echo Install Node.js 20 LTS or newer from https://nodejs.org/
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found. Reinstall Node.js with npm enabled.
  exit /b 1
)

echo Node version:
node --version
echo npm version:
npm --version
echo.

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env from .env.example
) else (
  echo Existing .env found; leaving it unchanged.
)

echo.
echo Installing npm dependencies...
call npm install
if errorlevel 1 (
  echo ERROR: npm install failed.
  exit /b 1
)

echo.
echo Preparing Moraya logo files...
call npm run logo
if errorlevel 1 (
  echo ERROR: Logo preparation failed.
  exit /b 1
)

echo.
echo Setup complete.
echo Next: run "npm run icons" to generate PWA icons.
echo After F7 adds src/main.tsx, run "npm run dev".
echo.
endlocal
