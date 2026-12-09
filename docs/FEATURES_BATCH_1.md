# SudsFlow Batch 1 — 10 New Features Summary

All 10 features ship behind owner-controlled toggles in **Settings → Features & Modules** (`business_settings.feature_flags`).

## Implemented Features & Tags

| # | Feature | Branch / Tag | Key Files & Capabilities |
|---|---|---|---|
| 1 | **Number-Plate Scanner at Check-in** | `feat-01-plate-scanner` | `parseScannedPlateText` + confusion swaps (`O/0`, `I/1`, `B/8`) in `@sudsflow/shared`, `PlateScannerModal.tsx` in `StaffRegisterPage.tsx`, arrival photo capture. |
| 2 | **Smart ETA & Delay Predictor** | `feat-02-smart-eta` | `computeSmartEta`, `evaluateDelaySeverity`, `0002_smart_eta.sql`, `eta.service.ts`, `GET /api/orders/eta-accuracy`, `POST /api/orders/check-delays`, `OwnerReportsPage.tsx`. |
| 3 | **WhatsApp Quick-Reply Buttons** | `feat-03-whatsapp-quick-replies` | `0003_whatsapp_quick_replies.sql`, HMAC-signed `Book now` / `Remind me next week` / `Stop messages` handlers, funnel analytics & simulator in `OwnerWhatsappPage.tsx`. |
| 4 | **UPI Payment Link + Auto-Reconciliation** | `feat-04-upi-payment-links` | `0004_payment_links.sql`, `payment-links.service.ts` (Razorpay/Mock + HMAC webhook verification + idempotency + reconciliation), `OwnerFinancePage.tsx`. |
| 5 | **Digital Wash Report Card** | `feat-05-wash-report-card` | `GET /api/public/report-card/:token` (masked plate, QC checklist, photos, zero PII leakage), mobile-first `WashReportCardPage.tsx` (`/report-card/:token`). |
| 6 | **Smart Upsell Suggestions at Check-in** | `feat-06-smart-upsell` | `0005_upsell_rules.sql`, `upsell.service.ts`, decline cooling period, conversion analytics, one-tap upsell chips in `StaffRegisterPage.tsx`. |
| 7 | **Bluetooth Thermal Printer Support (ESC/POS)** | `feat-07-thermal-printer` | `escpos.ts` (58mm/80mm token slip, key tag, GST receipt + QR), `printer.ts` (Web Bluetooth + offline queue + PDF/share fallback), `OwnerSettingsPage.tsx`, `InvoicePrintModal.tsx`. |
| 8 | **Discount, Void & Refund Approvals + Integrity Monitor** | `feat-08-approvals-integrity` | `0006_approvals_integrity.sql`, `approvals.service.ts`, RBAC-enforced `/api/approvals`, owner-only anomaly scan & review in `OwnerAuditPage.tsx`. |
| 9 | **Staff Daily Targets & Live Incentive Scoreboard** | `feat-09-staff-targets` | `incentives.ts` (multi-employee fractional credit & rework subtraction), `0007_staff_targets.sql`, `targets.service.ts`, `StaffDashboardPage.tsx`, `OwnerPeoplePage.tsx`. |
| 10 | **Vehicle Document Expiry Tracker & Reminders** | `feat-10-doc-expiry` | `0008_vehicle_doc_expiry.sql`, `doc-expiry.service.ts` (30/7/1d windows, deduplication, `customerConsents` opt-out, auto-cancel on renewal), `PUT /api/public/status/:token/documents`, `OwnerRemindersPage.tsx`. |

## External Accounts / Keys Needed for Live Production

Everything works out-of-the-box in **mock / test mode** without external keys. To switch to live providers:
1. **Razorpay Live UPI Payment Links**: Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `apps/api/.env` (when absent, SudsFlow automatically uses the built-in Mock Razorpay provider).
2. **WhatsApp Cloud API Quick Replies**: Submit the `Book now`, `Remind me next week`, and `Stop messages` button templates in Meta Business Manager (`en` & `ml`) and configure `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
3. **Bluetooth Thermal Printer**: Use an ESC/POS 58mm or 80mm BLE printer via Chrome/Android/iOS Capacitor (`OwnerSettingsPage` → **Scan & Pair Printer**). When unavailable, PDF/Share fallback is offered automatically.

## Verification Commands

```bash
npm run typecheck
npm run lint
npm run test --workspace=@sudsflow/shared
npm run test --workspace=@sudsflow/api
npm run test --workspace=@sudsflow/web
npm run build
```
