@echo off
echo ============================================================
echo   EchoReport Studio (White-Label) - Windows 10/11 Modern x64
echo ============================================================
call npm install --no-audit --no-fund
if errorlevel 1 ( pause & exit /b 1 )
call npm run build:win
if errorlevel 1 ( pause & exit /b 1 )
echo [SUCCESS] Built Modern Windows Portable and Setup .exe in windows-modern\dist\
pause
