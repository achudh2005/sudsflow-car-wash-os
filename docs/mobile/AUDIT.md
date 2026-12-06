# SudsFlow Mobile Readiness Audit (`feat/mobile-apps`)

## 1. Automated Source Audit Findings
- **Viewport height (`100vh`)**: 0 occurrences found. All shells use `min-h-screen`; updated `index.css` to support `100dvh` on mobile WebViews so on-screen keyboards do not clip bottom actions.
- **Browser dialogs (`alert`/`confirm`/`prompt`)**: 0 occurrences found. All confirmations and alerts use custom `Modal` and `ToastViewport`.
- **Safe-area insets**: `viewport-fit=cover` in `index.html` and `env(safe-area-inset-*)` in `index.css` handle iPhone Dynamic Island/home indicator and Android punch-hole/gesture bars.
- **Tap targets**: Primary staff buttons use `min-h-[64px]`; standard `Button` `md` uses `min-h-[48px]`; `sm` buttons updated to `min-h-[44px]` on touch viewports.
- **Storage (`localStorage`)**: `api.ts` (`sudsflow-api-url`) and `useThemeStore.ts` (`sudsflow-theme`, `sudsflow-outdoor`, `sudsflow-lefthand`) are mirrored to `@capacitor/preferences` on native so OS WebView cache eviction does not lose user preferences or server URL.
- **Hover-only interactions**: `squeaky-shine` hover effect is purely decorative; all actions are explicit tap targets.

## 2. Native Capacitor Capabilities Wired
- `@capacitor/app`: Android hardware back-button navigation (`window.history.back()`), app resume data refresh, and deep links (`https://<domain>/status/:token`).
- `@capacitor/camera`: Native camera & photo library capture helper for vehicle check-in / QC photos.
- `@capacitor/haptics`: Native tactile feedback on Ready for Pickup and status actions.
- `@capacitor/network`: Native connectivity listener feeding the IndexedDB offline outbox flush.
- `@capacitor/preferences`: Native persistent storage for preferences and API URL.
- `@capacitor/push-notifications`: FCM (Android) / APNs (iOS) permission & device token registration hook.
- `@capacitor/filesystem` + `@capacitor/share`: Save and share invoice PDFs and CSV reports natively.
- `@capacitor/status-bar` + `@capacitor/splash-screen`: Native ocean-navy splash & status bar styling.
