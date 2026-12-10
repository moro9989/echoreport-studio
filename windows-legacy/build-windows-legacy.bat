@echo off
echo ============================================================
echo   EchoReport Studio (White-Label) - Windows 7/8/8.1 Legacy
echo   Uses Electron 22.3.27 (last release supporting Win 7/8)
echo ============================================================
call npm install --no-audit --no-fund
if errorlevel 1 ( pause & exit /b 1 )
call npm run build:win:legacy
if errorlevel 1 ( pause & exit /b 1 )
echo [SUCCESS] Built Legacy Windows (x64 + 32-bit) .exe in windows-legacy\dist\
pause
