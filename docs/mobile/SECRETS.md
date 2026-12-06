# SudsFlow Mobile Release Secrets & Accounts Guide

Never commit keystores, `.p12` certificates, provisioning profiles, or `.p8` API keys to Git. Store them in **GitHub Repository Settings → Secrets and variables → Actions**.

## 1. Backend Production URLs (Required for Release Mobile Apps)
- `PRODUCTION_API_URL` — Public HTTPS URL of your deployed Express API (e.g., `https://api.sudsflow.in`).
- `PRODUCTION_WS_URL` — Public WSS/HTTPS URL for Socket.IO (e.g., `https://api.sudsflow.in`).

## 2. Android Signing Secrets (Required for Signed Release APK & Play Store AAB)
Generated in Phase 2 via `keytool`:
- `ANDROID_KEYSTORE_BASE64` — Base64-encoded `.jks` keystore (`base64 -w 0 sudsflow-release.jks`).
- `ANDROID_KEYSTORE_PASSWORD` — Keystore storepass.
- `ANDROID_KEY_ALIAS` — Key alias (e.g., `sudsflow`).
- `ANDROID_KEY_PASSWORD` — Key password.

## 3. Apple iOS Signing Secrets (Optional — Enables TestFlight / Ad Hoc Signed `.ipa`)
Without these secrets, the iOS workflow builds an **unsigned `.ipa`** for free 7-day sideloading (Sideloadly/AltStore) or Safari PWA fallback.
- `APPLE_TEAM_ID` — 10-character Apple Developer Team ID.
- `IOS_DISTRIBUTION_CERT_BASE64` — Base64-encoded Apple Distribution `.p12` certificate.
- `IOS_CERT_PASSWORD` — Password for the `.p12` file.
- `IOS_PROVISIONING_PROFILE_BASE64` — Base64-encoded `.mobileprovision` file.
- `APP_STORE_CONNECT_KEY_ID` — App Store Connect API Key ID (for TestFlight upload).
- `APP_STORE_CONNECT_ISSUER_ID` — App Store Connect Issuer UUID.
- `APP_STORE_CONNECT_KEY_BASE64` — Base64-encoded `.p8` private key.

## 4. Push Notifications (Optional)
- `FCM_SERVICE_ACCOUNT_BASE64` — Firebase Admin SDK service account JSON (base64) for Android FCM & iOS APNs relay.
