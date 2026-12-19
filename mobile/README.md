# সেবা বাজার — Android app for [allsheba.com](https://allsheba.com/)

A lightweight Capacitor 8 shell that turns the live site into an installable
Android app (APK). The website itself is loaded straight from `allsheba.com`,
so any change published on WordPress shows up in the app immediately — no app
rebuild needed.

## Download / install

The signed APK is published automatically on every build:

👉 **https://github.com/SM-Amzad-Hossain/Point-of-Sale-POS-System/releases/tag/apk-latest**

| File | |
|---|---|
| `seba-bazar-v1.0.0-release.apk` | signed release build (recommended) |
| `seba-bazar-v1.0.0-debug.apk` | debug build for testing |
| `SHA256SUMS.txt` | checksums |

On the phone: download the release APK → open it → allow **Install unknown apps**
for the browser/Files app if asked → Install → open **সেবা বাজার**.

## What the app does

- **Loads the live site** — `https://allsheba.com/` with Chromium (not Capacitor's
  Java HTML proxy), so gzip, cookies, caching, redirects and form POSTs behave
  exactly like in Chrome.
- **Branded launch** — Android 12+ splash screen with the সেবা বাজার logo, then a
  short branded loading page while the home page arrives.
- **Stays in the app** — links to `allsheba.com` / `*.allsheba.com` / `*.ghatokbari.com`
  open inside the app; `http://` links are upgraded to `https://`.
- **Opens the right app** — external websites, `tel:`, `mailto:`, `sms:`, WhatsApp,
  Google Maps, app stores… are handed to the matching system app.
- **Popups work** — `target="_blank"` / `window.open()` links go in-app for the site
  and to the matching app otherwise.
- **Back button** — walks the site's history; on the home page a second press within
  2 seconds exits the app.
- **Offline screen** — a branded "no internet" page in Bangla; retries automatically
  as soon as the connection returns (or when you tap "আবার চেষ্টা করুন").
- **Analytics-friendly** — requests carry an `AllShebaApp/1.0` user-agent suffix.

## Project layout

```
mobile/
├── capacitor.config.ts         # appId com.allsheba.app, appName সেবা বাজার
├── www/                        # bundled pages inside the APK
│   ├── index.html              #   branded loading page → redirects to allsheba.com
│   ├── offline.html            #   offline screen with auto-retry
│   └── logo.png
├── resources/                  # brand logo sources (from allsheba.com)
├── scripts/generate_assets.py  # Pillow script → launcher icons + splash icons
└── android/
    ├── app/src/main/AndroidManifest.xml
    ├── app/src/main/java/com/allsheba/app/MainActivity.java   # WebView shell
    ├── app/src/main/res/       # icons, splash icon, strings, theme
    └── keystore/               # release signing keystore (see its README)
```

## Build

### Automatically (GitHub Actions)

`.github/workflows/android.yml` runs on every push that touches `mobile/**`
(or manually from **Actions → Android APK → Run workflow**). It builds debug +
release APKs, verifies the release signature, uploads artifacts and updates the
`apk-latest` release.

### Locally

Requirements: Node 22+, JDK 21, Android SDK (platform 36, build-tools 36).

```bash
cd mobile
npm ci
npx cap sync android
cd android && ./gradlew assembleDebug        # → app/build/outputs/apk/debug/app-debug.apk
# or the signed release build
./gradlew assembleRelease                    # → app/build/outputs/apk/release/app-release.apk
```

To regenerate the icons/splash after changing the logo:

```bash
pip install pillow
python3 scripts/generate_assets.py
```

## Versioning

- `versionCode` / `versionName` live in `mobile/android/app/build.gradle`.
- Bump **both** for every release. Keep using the same keystore so phones accept the
  update over the installed app.

## Notes

- WebView debugging can be enabled for testing by setting
  `webContentsDebuggingEnabled: true` under `android` in `capacitor.config.ts`.
- The `com.allsheba.app` signing key is in `android/keystore/`. Read
  [`android/keystore/README.md`](android/keystore/README.md) before publishing on
  Google Play or if this repo is ever made private/shared.
