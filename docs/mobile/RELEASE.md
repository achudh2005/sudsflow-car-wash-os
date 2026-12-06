# SudsFlow Mobile Release Guide (Android + iOS)

## 1. Automated GitHub Releases
Pushing any tag matching `v1.*` or `mobile-*` (for example, `git tag -a v1.0.4 -m "Release v1.0.4" && git push origin v1.0.4`) automatically runs **both**:
- [android-apk.yml](../../.github/workflows/android-apk.yml) → builds signed `SudsFlow-Android-Release.apk` and `SudsFlow-Android-Release.aab`
- [ios-build.yml](../../.github/workflows/ios-build.yml) → builds `SudsFlow-iOS-Signed.ipa` (if Apple secrets are configured) or `SudsFlow-iOS-Unsigned.ipa` (fallback)

Both workflows attach their outputs to the same GitHub Release for that tag.

## 2. Production Backend URL (Required for Standalone Mobile Apps)
Before cutting a production release, deploy `apps/api` to a public HTTPS host and add these two GitHub Actions Secrets (`Repository Settings → Secrets and variables → Actions`):
- `PRODUCTION_API_URL` (e.g. `https://api.sudsflow.in`)
- `PRODUCTION_WS_URL` (e.g. `https://api.sudsflow.in`)

## 3. Installing on Android
1. Download `SudsFlow-Android-Release.apk` from the GitHub Release.
2. Tap the `.apk` on Android (enable **Install unknown apps** once if prompted) and install.
3. For Google Play Store, upload `SudsFlow-Android-Release.aab` to Play Console.

## 4. Installing on iOS (Apple iPhone / iPad)
- **TestFlight / Ad Hoc (Paid Apple Developer Account)**: Configure the Apple secrets listed in [SECRETS.md](./SECRETS.md) and tag a release. TestFlight uploads automatically when `APP_STORE_CONNECT_*` secrets are present.
- **Free Sideload (No Paid Account)**: Download `SudsFlow-iOS-Unsigned.ipa` and install via Sideloadly or AltStore using a free Apple ID (re-sign every 7 days).
- **Zero-Install PWA Fallback**: Open the hosted SudsFlow web app in **Safari** → tap **Share** → **Add to Home Screen**.
