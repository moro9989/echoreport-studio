<p align="center">
  <img src="assets/github_social_preview_1280x640.png" width="1280" alt="EchoReport Studio Logo" />
</p>

# EchoReport Studio — White-Label Public Edition

Offline-ready Transthoracic Echocardiography (TTE) Reporting Suite supporting **Standard Hospital**, **Private Clinic**, and **Unified EgSC / EEWG (2024)** report formats with customizable branding, 17-segment B&W-compatible Bull's-Eye, auto-calculations, and exact Word `.doc` + Print/PDF export.

## Platform Matrix

| Platform | Folder / File | Target OS & Architecture | Build / Run Command |
| :--- | :--- | :--- | :--- |
| **Web / Portable (Any OS)** | `www/index.html` | Windows, macOS, Linux, ChromeOS | Open `www/index.html` directly in any browser |
| **Windows (Modern)** | `windows-modern/` | Windows 10 & 11 (x64, Electron 33) | Run `build-windows-modern.bat` |
| **Windows (Legacy)** | `windows-legacy/` | Windows 7, 8 & 8.1 (x64 + 32-bit, Electron 22.3.27) | Run `build-windows-legacy.bat` |
| **macOS** | `macos/` | macOS 11+ (Apple Silicon `arm64` + Intel `x64`, DMG/ZIP) | Run `./build-macos.sh` on macOS |
| **Linux** | `linux/` | Ubuntu / Debian / Fedora (`AppImage` + `.deb`, x64) | Run `./build-linux.sh` on Linux |
| **Android (Modern)** | Pre-built APK in `EchoReport_Studio_WhiteLabel_Android_APKs.zip` + `android-modern/` | Android 8.0–15 (API 26–34) | Install `EchoReport_Studio_WhiteLabel_Android_Modern_API26-34.apk` |
| **Android (Legacy)** | Pre-built APK in `EchoReport_Studio_WhiteLabel_Android_APKs.zip` + `android-legacy/` | Android 5.1–13 (API 22–33) | Install `EchoReport_Studio_WhiteLabel_Android_Legacy_API22-33.apk` |

## Notes
- **Do not run `npm audit fix --force`** inside Electron folders (those advisories belong only to build-time packager devDependencies and forcing major bumps breaks Electron versions).
- **Custom Branding:** Open the **Unified EgSC Custom Branding** or **Patient & Report Header** panels inside the app to set your own institution name, physician name, logo, footer, and accent color.
