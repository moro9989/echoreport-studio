@echo off
setlocal EnableDelayedExpansion
echo ============================================================
echo   EchoReport Studio - Android APK Builder (Auto-SDK Setup)
echo ============================================================

REM 1. Detect existing Android SDK on Windows
set "FOUND_SDK="
if defined ANDROID_HOME if exist "%ANDROID_HOME%\platforms" set "FOUND_SDK=%ANDROID_HOME%"
if not defined FOUND_SDK if defined ANDROID_SDK_ROOT if exist "%ANDROID_SDK_ROOT%\platforms" set "FOUND_SDK=%ANDROID_SDK_ROOT%"
if not defined FOUND_SDK if exist "%LOCALAPPDATA%\Android\Sdk\platforms" set "FOUND_SDK=%LOCALAPPDATA%\Android\Sdk"
if not defined FOUND_SDK if exist "C:\Android\Sdk\platforms" set "FOUND_SDK=C:\Android\Sdk"
if not defined FOUND_SDK if exist "%~dp0.android-sdk\platforms" set "FOUND_SDK=%~dp0.android-sdk"

REM 2. If no Android SDK is installed, download lightweight Google Command-Line Tools locally
if not defined FOUND_SDK (
  echo [INFO] No Android SDK detected. Downloading Google Android Command-Line Tools into .android-sdk...
  set "FOUND_SDK=%~dp0.android-sdk"
  if not exist "!FOUND_SDK!\cmdline-tools\latest\bin\sdkmanager.bat" (
    mkdir "!FOUND_SDK!\cmdline-tools" 2>nul
    powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip' -OutFile '%~dp0cmdline-tools.zip'"
    powershell -NoProfile -Command "Expand-Archive -Path '%~dp0cmdline-tools.zip' -DestinationPath '!FOUND_SDK!\cmdline-tools\tmp' -Force"
    move "!FOUND_SDK!\cmdline-tools\tmp\cmdline-tools" "!FOUND_SDK!\cmdline-tools\latest" >nul
    rmdir /s /q "!FOUND_SDK!\cmdline-tools\tmp" 2>nul
    del /q "%~dp0cmdline-tools.zip" 2>nul
  )
  set "ANDROID_HOME=!FOUND_SDK!"
  set "ANDROID_SDK_ROOT=!FOUND_SDK!"
  echo [INFO] Installing Android SDK 34 platform & build-tools...
  powershell -NoProfile -Command "1..20 | ForEach-Object { 'y' } | & '!FOUND_SDK!\cmdline-tools\latest\bin\sdkmanager.bat' --licenses" >nul 2>&1
  call "!FOUND_SDK!\cmdline-tools\latest\bin\sdkmanager.bat" "platform-tools" "platforms;android-34" "build-tools;34.0.0"
)

set "ANDROID_HOME=!FOUND_SDK!"
set "ANDROID_SDK_ROOT=!FOUND_SDK!"
echo [OK] Using Android SDK: !FOUND_SDK!

echo [INFO] Setting up Capacitor Android project...
call npm install --no-audit --no-fund
if not exist "android" call npx cap add android
call npx cap sync android

echo [INFO] Applying launcher icons and persistent signing keystore...
call node configure-android.js
if errorlevel 1 (
  echo [ERROR] configure-android.js failed.
  pause
  exit /b 1
)

REM 3. Write android\local.properties with escaped Windows path
set "SDK_ESC=!FOUND_SDK:\=\\!"
set "SDK_ESC=!SDK_ESC::=\:!"
echo sdk.dir=!SDK_ESC!> "android\local.properties"
echo [OK] Wrote android\local.properties

echo [INFO] Compiling debug APK with Gradle...
cd android
call gradlew.bat assembleDebug
if errorlevel 1 (
  echo.
  echo [ERROR] Gradle build failed. Check the messages above.
  pause
  exit /b 1
)

copy /Y "app\build\outputs\apk\debug\app-debug.apk" "..\..\EchoReport_Studio.apk" >nul
echo.
echo [SUCCESS] APK ready at:
echo   1. android-capacitor\android\app\build\outputs\apk\debug\app-debug.apk
echo   2. EchoReport_Studio.apk (in the main bundle folder)
pause
