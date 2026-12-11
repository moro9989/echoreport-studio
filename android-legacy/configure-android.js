#!/usr/bin/env node
/**
 * Configures the Capacitor Android project identically on local Windows builds
 * and GitHub Actions CI:
 *   1. Installs pre-rendered Adaptive & Legacy launcher icons (Android 5-15+)
 *      and removes Capacitor's default vector icon overrides.
 *   2. Installs native EchoAndroidBridge in MainActivity.java so JSON backups,
 *      PDFs, and Word reports save directly to Downloads/EchoReport_Studio/
 *      via Android MediaStore and open the native Android Share Sheet.
 *   3. Configures a persistent project debug.keystore so local and CI APKs
 *      share the exact same signing certificate (no package conflict errors).
 *   4. Sets a monotonically increasing versionCode so newer APKs always
 *      upgrade cleanly in place.
 */

const fs = require("fs");
const path = require("path");

const rootDir = __dirname;
const androidDir = path.join(rootDir, "android");
const resDir = path.join(androidDir, "app", "src", "main", "res");
const iconsDir = path.join(rootDir, "android_icons");
const buildGradlePath = path.join(androidDir, "app", "build.gradle");
const keystorePath = path.join(rootDir, "debug.keystore");

if (!fs.existsSync(androidDir)) {
  console.error("[ERROR] android/ directory not found. Run 'npx cap add android' first.");
  process.exit(1);
}

// 1. Remove Capacitor default vector foregrounds/backgrounds that override PNGs on Android 8+
if (fs.existsSync(resDir)) {
  for (const entry of fs.readdirSync(resDir)) {
    if (!entry.startsWith("drawable")) continue;
    const subDir = path.join(resDir, entry);
    if (!fs.statSync(subDir).isDirectory()) continue;
    for (const file of fs.readdirSync(subDir)) {
      if (file.includes("ic_launcher_foreground") || file === "ic_launcher_background.xml") {
        fs.unlinkSync(path.join(subDir, file));
      }
    }
  }
}

// 2. Copy pre-rendered adaptive + legacy icons into android/app/src/main/res
function copyRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

if (fs.existsSync(iconsDir)) {
  copyRecursive(iconsDir, resDir);
  console.log("[OK] Applied Adaptive & Legacy launcher icons to android/app/src/main/res");
} else {
  console.warn("[WARN] android_icons/ directory not found; skipping icon copy.");
}

// 3. Install native EchoAndroidBridge in MainActivity.java + FileProvider cache-path
const capConfigPath = path.join(rootDir, "capacitor.config.json");
const capConfig = JSON.parse(fs.readFileSync(capConfigPath, "utf8"));
const appId = capConfig.appId || "eg.gov.manfalut.echoreport";
const javaPkgPath = path.join(androidDir, "app", "src", "main", "java", ...appId.split("."));
fs.mkdirSync(javaPkgPath, { recursive: true });

const mainActivityJava = `package ${appId};

import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new EchoAndroidBridge(), "EchoAndroid");
        }
    }

    private static String sanitizeName(String name) {
        if (name == null || name.trim().isEmpty()) return "EchoReport_File.bin";
        return name.replaceAll("[\\\\\\\\/:*?\\"<>|]", "_").trim();
    }

    private static String sanitizeSubdir(String subdir) {
        if (subdir == null || subdir.trim().isEmpty()) return "";
        String cleaned = subdir.replace("..", "").replaceAll("[^a-zA-Z0-9_\\\\-/ ]", "_").trim();
        while (cleaned.startsWith("/")) cleaned = cleaned.substring(1);
        while (cleaned.endsWith("/")) cleaned = cleaned.substring(0, cleaned.length() - 1);
        return cleaned;
    }

    private static String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\\\", "\\\\\\\\").replace("\\"", "\\\\\\"").replace("\\n", " ").replace("\\r", " ");
    }

    public class EchoAndroidBridge {
        @JavascriptInterface
        public String saveFileToDownloads(String filename, String mimeType, String base64Data, String relativeSubdir) {
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String safeName = sanitizeName(filename);
                String safeMime = (mimeType == null || mimeType.trim().isEmpty()) ? "application/octet-stream" : mimeType.trim();
                String extraSub = sanitizeSubdir(relativeSubdir);
                String subFolder = extraSub.isEmpty() ? "EchoReport_Studio" : ("EchoReport_Studio/" + extraSub);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + subFolder);
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        return "{\\"ok\\":false,\\"error\\":\\"Could not create Downloads entry\\"}";
                    }
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                        if (os == null) {
                            return "{\\"ok\\":false,\\"error\\":\\"Could not open output stream\\"}";
                        }
                        os.write(bytes);
                        os.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, values, null, null);
                } else {
                    File baseDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    File targetDir = new File(baseDir, subFolder);
                    if (!targetDir.exists()) targetDir.mkdirs();
                    File outFile = new File(targetDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                }
                String displayPath = "Downloads/" + subFolder + "/" + safeName;
                return "{\\"ok\\":true,\\"path\\":\\"" + escapeJson(displayPath) + "\\"}";
            } catch (Exception e) {
                return "{\\"ok\\":false,\\"error\\":\\"" + escapeJson(e.getMessage()) + "\\"}";
            }
        }

        @JavascriptInterface
        public String shareFile(String filename, String mimeType, String base64Data) {
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String safeName = sanitizeName(filename);
                String safeMime = (mimeType == null || mimeType.trim().isEmpty()) ? "*/*" : mimeType.trim();

                File shareDir = new File(getCacheDir(), "shared");
                if (!shareDir.exists()) shareDir.mkdirs();
                File outFile = new File(shareDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                Uri contentUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );

                runOnUiThread(() -> {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType(safeMime);
                    sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                    sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                    sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(sendIntent, "Share " + safeName));
                });
                return "{\\"ok\\":true}";
            } catch (Exception e) {
                return "{\\"ok\\":false,\\"error\\":\\"" + escapeJson(e.getMessage()) + "\\"}";
            }
        }

        @JavascriptInterface
        public String openDownloadsFolder() {
            try {
                runOnUiThread(() -> {
                    try {
                        Intent intent = new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception ex) {
                        Intent fallback = new Intent(Intent.ACTION_VIEW);
                        fallback.setDataAndType(Uri.parse("content://com.android.externalstorage.documents/root/primary"), "*/*");
                        try { startActivity(fallback); } catch (Exception ignored) {}
                    }
                });
                return "{\\"ok\\":true}";
            } catch (Exception e) {
                return "{\\"ok\\":false,\\"error\\":\\"" + escapeJson(e.getMessage()) + "\\"}";
            }
        }
    }
}
`;

fs.writeFileSync(path.join(javaPkgPath, "MainActivity.java"), mainActivityJava, "utf8");

// Ensure FileProvider allows sharing from cacheDir/shared
const xmlDir = path.join(resDir, "xml");
fs.mkdirSync(xmlDir, { recursive: true });
const filePathsXml = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-path name="my_images" path="." />
    <cache-path name="my_cache_images" path="." />
    <files-path name="my_files" path="." />
</paths>
`;
fs.writeFileSync(path.join(xmlDir, "file_paths.xml"), filePathsXml, "utf8");
console.log("[OK] Installed native EchoAndroidBridge in MainActivity.java & file_paths.xml");

// 4. Patch android/app/build.gradle for persistent debug.keystore & monotonic versionCode
if (!fs.existsSync(buildGradlePath)) {
  console.error("[ERROR] android/app/build.gradle not found.");
  process.exit(1);
}
if (!fs.existsSync(keystorePath)) {
  console.error("[ERROR] android-capacitor/debug.keystore not found.");
  process.exit(1);
}

let gradle = fs.readFileSync(buildGradlePath, "utf8");

// Monotonic versionCode: minutes since Unix epoch (~29,950,000 in 2026; max 2,147,483,647)
const versionCode = process.env.ANDROID_VERSION_CODE
  ? parseInt(process.env.ANDROID_VERSION_CODE, 10)
  : Math.floor(Date.now() / 60000);

if (/versionCode\s+\d+/.test(gradle)) {
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
} else {
  gradle = gradle.replace(/defaultConfig\s*\{/, `defaultConfig {\n        versionCode ${versionCode}`);
}

const SIGNING_MARKER = "// ECHOREPORT_PERSISTENT_DEBUG_SIGNING";
if (!gradle.includes(SIGNING_MARKER)) {
  const signingBlock = [
    `    ${SIGNING_MARKER}`,
    `    signingConfigs {`,
    `        debug {`,
    `            storeFile file("../../debug.keystore")`,
    `            storePassword "android"`,
    `            keyAlias "androiddebugkey"`,
    `            keyPassword "android"`,
    `        }`,
    `    }`,
  ].join("\n");

  gradle = gradle.replace(/buildTypes\s*\{/, `${signingBlock}\n    buildTypes {\n        debug {\n            signingConfig signingConfigs.debug\n        }`);
}

fs.writeFileSync(buildGradlePath, gradle, "utf8");
console.log(`[OK] Configured persistent debug.keystore & versionCode ${versionCode} in android/app/build.gradle`);
