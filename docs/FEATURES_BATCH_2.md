# SudsFlow Batch 2 — Features 11 to 20 Summary

All 10 features ship behind owner-controlled toggles in **Settings → Features & Modules** (`business_settings.feature_flags`).

## Implemented Features & Tags

| # | Feature | Branch / Tag | Key Files & Capabilities |
|---|---|---|---|
| 11 | **Car Care Profile & My Garage** | `feat-11-care-profile` | `0009_care_profile.sql`, `care-profile.service.ts`, critical-instruction wash gate (`washing_started` blocked until `POST /api/orders/:id/acknowledge-care`), customer My Garage (`/api/public/status/:token/garage` + rebook) in `CustomerStatusPage.tsx` & `StaffQueuePage.tsx`. |
| 12 | **WhatsApp Concierge Bot with Human Handoff** | `feat-12-concierge-bot` | `0010_concierge_bot.sql`, bilingual (`en`/`ml`) `concierge.service.ts` (live price list, guided booking, phone-isolated car check, timings/location, spam block, 30m human handoff pause), simulator & analytics in `OwnerWhatsappPage.tsx`. |
| 13 | **Virtual Queue with Live Position** | `feat-13-virtual-queue` | `0011_virtual_queue.sql`, `queue.service.ts` (unique ordered `Q-XXX` tokens, PII-free TV board, call-next, skip/no-show/rejoin, convert to order), public `/queue` page (`VirtualQueuePage.tsx`). |
| 14 | **Evidence Vault (Tamper-Evident Condition Reports)** | `feat-14-evidence-vault` | `0012_evidence_vault.sql`, write-once `evidence.service.ts` with server-side SHA-256 hashing, public QR hash verification (`/api/public/evidence/:orderId/verify`), dispute notes, retention purge, verifier in `OwnerAuditPage.tsx`. |
| 15 | **Equipment & Maintenance Tracker** | `feat-15-equipment-tracker` | `0013_equipment_tracker.sql`, `equipment.service.ts`, 2-tap issue reporting, confirmed expense posting (`Equipment Maintenance`), automatic bay capacity reduction in `bookings.service.ts`, `OwnerInventoryPage.tsx`. |
| 16 | **Water & Power Tracker with Cost per Wash** | `feat-16-utility-tracker` | Pure meter-delta (with rollover) & leak detection in `utilities.ts`, `0014_utility_tracker.sql`, `utilities.service.ts`, `/api/utilities/analytics`, panel in `OwnerFinancePage.tsx`. |
| 17 | **Opening & Closing Checklists with Photo Proof** | `feat-17-opening-closing-checklists` | `0015_opening_closing_checklists.sql`, `checklists.service.ts` (photo-proof enforcement for required/flagged items, cash drawer cross-check, owner review), `OwnerAttendancePage.tsx`. |
| 18 | **Shared Device Mode with PIN Switching** | `feat-18-shared-device-pin` | `0016_shared_device_pin.sql`, `stations.service.ts` (salted scrypt PINs, obvious-PIN rejection, 5-attempt lockout + owner reset, audit attribution, force lock/revoke), `OwnerSettingsPage.tsx`. |
| 19 | **Demand Forecast & Staffing Planner** | `feat-19-demand-forecast` | Pure 14-day seasonal weekday forecaster with confidence bands, festival lift & MAPE in `forecast.ts`, advisory `forecast.service.ts` (`/api/reports/forecast`) with stock prep alerts, `OwnerReportsPage.tsx`. |
| 20 | **Flash Offer Autopilot for Quiet Hours** | `feat-20-flash-autopilot` | `0017_flash_autopilot.sql`, `flash-autopilot.service.ts` (live bay utilisation detection, quiet hours, opt-in & min-gap guardrails, daily budget cap, unique single-use coupons, auto-stop), `OwnerGrowthPage.tsx`. |

## Permissions & Security

- **Owner-only / Manager**: `SETTINGS_MANAGE` (Feature flags, Shared Stations), `FINANCE_REPORTS` / `EXPENSES_MANAGE` (Utilities, Forecast), `WHATSAPP_MANAGE` (Concierge Simulator/Analytics, Flash Autopilot), `INVENTORY_MANAGE` (Equipment registration & service), `ATTENDANCE_MANAGE` (Checklist templates & review).
- **Staff**: `ORDERS_UPDATE_STATUS` (Care acknowledgement, Evidence capture, Queue call-next), `ATTENDANCE_SELF` (Checklist submission), `POST /api/inventory/equipment/:id/issue` (2-tap issue report).
- **Public / Customer**: Tokenized My Garage (`/api/public/status/:token/garage`), Virtual Queue (`/api/public/queue/*` — TV board hides all PII), Public Evidence Hash Verification (`/api/public/evidence/:orderId/verify`).

## Accounts, Keys & Hardware Needed for Live Production

Everything runs in **mock / local mode** without external credentials. To enable live integrations:
1. **WhatsApp Cloud API (Features 12, 13, 20)**: Configure `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and approve the Flash Offer marketing template in Meta Business Manager.
2. **S3 / Object-Lock Storage (Feature 14)**: Optional if moving from data-URI/local storage to immutable cloud object-lock buckets (`S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).
3. **Shared Counter Tablet Hardware (Feature 18)**: Enable `sharedDevicePin` in **Settings → Features & Modules** and register your counter tablet under **Shared Device Stations**.

## Verification Commands

```bash
npm run typecheck
npm run lint
npm run test --workspace=@sudsflow/shared
npm run test --workspace=@sudsflow/api
npm run test --workspace=@sudsflow/web -- --no-file-parallelism
npm run build
```
