# Changelog

All notable changes to **SudsFlow: Car Wash Business OS** are documented in this file.

## [feat-batch5-51-70-fleet-eco] - Batch 5: Autonomous Retention, EV/Fleet & Enterprise Ecosystem (Features 51–70)

### Added
- `/api/enterprise` & `GET /api/public/studio-metrics` routes (`enterprise.service.ts`, `enterprise.routes.ts`) with EV High-Voltage Safety Protocol, Corporate/Taxi Fleet Portal, Ceramic Coating Warranty Tracker, Dynamic Peak/Off-Peak Pricing, AI Review Reply Assistant, AI Customer Churn Radar, Multi-Branch Benchmark Leaderboard, EOD Owner Digest, GSTR-1/Tally JSON Export, Partner Cross-Promo Vouchers, Owner Voice KPI Query, Backup Health Heartbeat, and Public Eco Transparency Board.
- `futuristic-enterprise.test.ts` verifying RBAC and all Batch 5 endpoints.
- AI Churn Radar, Multi-Branch Benchmarks, and GSTR-1/Tally Export in `OwnerReportsPage.tsx`, plus Public Eco Transparency badge in `HomePage.tsx`.

## [feat-batch4-36-50-smart-ops] - Batch 4: Next-Gen Operations, Bay Telemetry & Staff Superpowers (Features 36–50)

### Added
- `/api/ops-pro` routes & `ops-pro.service.ts` with Live Bay Sensor Telemetry & Alerts, Chemical Dilution & Dosing Calculator, Staff Wellness Score, Shift Swap Marketplace, NFC/QR Key Rack Locator, Optimal Bay Balancer, Low-Stock Reorder PO Drafts, Bottleneck Queue-Drain Simulator, and Digital SOP Guides.
- `futuristic-ops.test.ts` covering telemetry alerts, chemical dosing, shift swaps, key rack, optimal bay, and RBAC on bottleneck simulator.
- Sunlight High-Contrast & Wet-Glove Tap Mode toggles + Chemical Dilution Guide in `StaffDashboardPage.tsx`, and Optimal Next Bay & Bottleneck Simulator in `OwnerOrdersBoardPage.tsx`.

## [feat-batch3-21-35-ai-cx] - Batch 3: Futuristic Customer Experience & Smart AI Studio (Features 21–35)

### Added
- `0018_futuristic_suite.sql` & Drizzle schema (`crew_tips`, `wash_passes`, `valet_trips`, `household_wallets`, `bay_telemetry`, `shift_swaps`, `key_rack_slots`, `fleet_accounts`, `coating_warranties`, `partner_vouchers`).
- Pure engines in `@sudsflow/shared`: AI Paint & Swirl Analyzer, Voice Wash Command Parser, Real-Data Eco Savings Calculator, 4-Language Customer Dictionary (EN/ML/HI/TA), Gloss Delta Scorer, and Interactive Package Recommender.
- `/api/cx` & `/api/public/cx` routes + `cx.service.ts` with Wash Passes, Valet OTP Tracker, Household Wallet, 48h Rain Guarantee, One-Tap Crew Tipping, Lounge Wi-Fi & Comfort, and Milestone Celebrations.
- `VoiceCheckInButton`, AI Paint & Package Advisor in `StaffRegisterPage.tsx`, 4-language & Crew Tipping & Rain Guarantee & Valet OTP in `CustomerStatusPage.tsx`, and Futuristic Feature Toggles in `OwnerSettingsPage.tsx`.

## [feat-20-flash-autopilot] - Flash Offer Autopilot for Quiet Hours

### Added
- `flash_offer_campaigns` and `flash_offer_dispatches` migration (`0017_flash_autopilot.sql`).
- Live bay utilisation quiet-window detector (`flash-autopilot.service.ts`) with quiet-hours guardrails, opt-in enforcement, minimum customer gap deduplication, daily budget cap, unique single-use coupon generation, and auto-stop when bays fill.
- Flash Offer Autopilot panel in `OwnerGrowthPage.tsx`.

## [feat-19-demand-forecast] - Demand Forecast & Staffing Planner

### Added
- 14-day seasonal weekday forecaster with confidence bands, festival lift, cold-start indicator (< 8 weeks), and MAPE helper (`forecast.ts` & `forecast.test.ts`).
- Read-only `forecast.service.ts` + `GET /api/reports/forecast` with advisory staffing & chemical stock prep alerts.
- 14-Day Demand Forecast & Staffing Planner card in `OwnerReportsPage.tsx`.

## [feat-18-shared-device-pin] - Shared Device Mode with PIN Switching

### Added
- `shared_stations` and `staff_pins` migration (`0016_shared_device_pin.sql`), salted scrypt PIN hashing, obvious-PIN rejection, 5-attempt brute-force lockout + owner reset, and audit attribution (`stations.service.ts`).
- Shared Device Stations & PIN Switching management card in `OwnerSettingsPage.tsx`.

## [feat-17-opening-closing-checklists] - Opening & Closing Checklists with Photo Proof

### Added
- `shift_checklist_templates` and `shift_checklist_submissions` migration (`0015_opening_closing_checklists.sql`), photo-proof enforcement for required/flagged items, cash drawer closing cross-check, and owner review API (`checklists.service.ts`).
- Today's Opening & Closing Checklist review card in `OwnerAttendancePage.tsx`.

## [feat-16-utility-tracker] - Water & Power Tracker with Cost per Wash

### Added
- Pure meter-delta (with rollover), cost-per-wash, and leak/spike detection helpers (`utilities.ts` & `utilities.test.ts`) in `@sudsflow/shared`.
- `utility_readings` migration (`0014_utility_tracker.sql`), `utilities.service.ts`, `/api/utilities/analytics` & `/api/utilities/readings` routes, and integration tests.
- Water & Power Cost per Wash panel in `OwnerFinancePage.tsx`.

## [feat-15-equipment-tracker] - Equipment & Maintenance Tracker

### Added
- `equipment_assets` and `equipment_service_logs` migration (`0013_equipment_tracker.sql`), issue reporting, service completion with confirmed expense posting (`Equipment Maintenance`), and automatic booking bay capacity reduction when a bay is out of service.
- Equipment & Maintenance Tracker panel in `OwnerInventoryPage.tsx`.

## [feat-14-evidence-vault] - Evidence Vault (Tamper-Evident Condition Reports)

### Added
- `evidence_records` and `evidence_disputes` migration (`0012_evidence_vault.sql`).
- Write-once evidence capture with server-side SHA-256 hashing (`evidence.service.ts`), public QR hash verification (`GET /api/public/evidence/:orderId/verify`), dispute notes, and retention purge.
- Evidence Vault SHA-256 verifier panel in `OwnerAuditPage.tsx`.

## [feat-13-virtual-queue] - Virtual Queue with Live Position

### Added
- `virtual_queue_tokens` migration (`0011_virtual_queue.sql`) and `queue.service.ts` with unique ordered `Q-XXX` tokens, PII-free TV lounge board (`maskedPlate` only), call-next, skip/no-show/rejoin, and one-tap conversion to `service_orders`.
- Public QR Virtual Queue page (`/queue` in `VirtualQueuePage.tsx`) and staff Call Next controls in `StaffQueuePage.tsx`.

## [feat-12-concierge-bot] - WhatsApp Concierge Bot with Human Handoff

### Added
- `concierge_sessions` and `concierge_events` migration (`0010_concierge_bot.sql`).
- Bilingual (`en`/`ml`) WhatsApp Concierge Bot (`concierge.service.ts`) with live price list, guided booking flow, sender-phone-isolated car status check, timings/location, spam protection, and 30-minute human handoff pause.
- Concierge Bot simulator, handoff queue, and analytics panel in `OwnerWhatsappPage.tsx`.

## [feat-11-care-profile] - Car Care Profile & My Garage

### Added
- `vehicle_care_profiles` and `care_profile_acknowledgements` migration (`0009_care_profile.sql`) plus Batch 2 feature flags in `settings.ts` and `OwnerSettingsPage.tsx`.
- Critical instruction wash gate in `orders.service.ts` requiring `POST /api/orders/:id/acknowledge-care` before `washing_started`.
- Customer My Garage endpoints (`/api/public/status/:token/garage`) and UI in `CustomerStatusPage.tsx` + `StaffQueuePage.tsx`.

## [feat-10-doc-expiry] - Vehicle Document Expiry Tracker & Reminders

### Added
- `service_due_date` and `fitness_expiry` columns on `vehicles` plus `doc_expiry_reminders` table (`0008_vehicle_doc_expiry.sql`).
- 30/7/1-day document expiry scheduler (`doc-expiry.service.ts`) with deduplication, `customerConsents` opt-out enforcement, and auto-cancellation when dates are renewed.
- Customer self-update endpoint `PUT /api/public/status/:token/documents` and Owner Document Expiry Alerts card in `OwnerRemindersPage.tsx`.

## [feat-09-staff-targets] - Staff Daily Targets & Live Incentive Scoreboard

### Added
- Pure incentive payout calculator (`computeIncentivePayout`) with multi-employee fractional credit & rework subtraction in `@sudsflow/shared`.
- `staff_targets` and `incentive_payouts` migration (`0007_staff_targets.sql`), RBAC-enforced live progress/scoreboard API, and owner payout approval posting to `salary_transactions`.
- Live target progress ring in `StaffDashboardPage.tsx` and target/incentive approval controls in `OwnerPeoplePage.tsx`.

## [feat-08-approvals-integrity] - Discount, Void & Refund Approvals + Integrity Monitor

### Added
- `approval_requests` and `integrity_alerts` migration (`0006_approvals_integrity.sql`), RBAC-protected `/api/approvals` workflow, expiration handling, and owner-only integrity anomaly scanner (`cash_variance`, `frequent_voids`, `high_discount_rate`).
- Approvals & Integrity Monitor dashboard panels in `OwnerAuditPage.tsx`.
- Integration tests in `apps/api/src/__tests__/approvals-integrity.test.ts`.

## [feat-07-thermal-printer] - Bluetooth Thermal Printer Support (ESC/POS)

### Added
- 58mm/80mm ESC/POS thermal layout generator (`formatEscPosTokenSlip`, `formatEscPosKeyTag`, `formatEscPosReceipt`, `formatEscPosTestPrint`) with QR codes and rupee formatting in `@sudsflow/shared`.
- Web Bluetooth printer pairing, saved default printer config, and offline print queue (`apps/web/src/lib/printer.ts`).
- Bluetooth Thermal Printer pairing & Test Print preview card in `OwnerSettingsPage` and ESC/POS Thermal Print button in `InvoicePrintModal`.

## [feat-06-smart-upsell] - Smart Upsell Suggestions at Check-in

### Added
- `upsell_rules` and `upsell_events` migration (`0005_upsell_rules.sql`), rules engine (`upsell.service.ts`), decline cooldown enforcement, and owner conversion analytics.
- One-tap Smart Upsell suggestion chips wired into `StaffRegisterPage.tsx`.
- Integration tests in `apps/api/src/__tests__/smart-upsell.test.ts`.

## [feat-05-wash-report-card] - Digital Wash Report Card

### Added
- Public tokenized `GET /api/public/report-card/:token` endpoint with partially masked plate, zero PII leakage, QC checklist, duration, and `410` expiry handling.
- Mobile-first `/report-card/:token` page (`WashReportCardPage.tsx`) with share & Google review routing.
- API & UI tests (`report-card.test.ts`, `report-card-ui.test.tsx`).

## [feat-04-upi-payment-links] - UPI Payment Links & Reconciliation

### Added
- `payment_links` migration (`0004_payment_links.sql`), Razorpay-compatible/Mock link generator, HMAC-verified idempotent webhook reconciliation, and summary report (`payment-links.service.ts`).
- `Send Payment Link` & `UPI Payment Links & Reconciliation` panel in `OwnerFinancePage.tsx`.
- Integration tests in `apps/api/src/__tests__/payment-links.test.ts`.

## [feat-03-whatsapp-quick-replies] - WhatsApp Quick-Reply Buttons

### Added
- HMAC-signed idempotent WhatsApp Quick-Reply handling (`book_now`, `remind_next_week`, `stop_messages`) with `whatsapp_quick_reply_events` migration (`0003_whatsapp_quick_replies.sql`).
- Interactive Quick-Reply simulator buttons and funnel analytics cards in `OwnerWhatsappPage.tsx`.
- Integration tests in `apps/api/src/__tests__/whatsapp-quick-replies.test.ts`.

## [feat-02-smart-eta] - Smart ETA & Delay Predictor

### Added
- Learned median Smart ETA engine (`computeSmartEta`, `evaluateDelaySeverity`) with `<20` sample cold-start fallback (`packages/shared`).
- `service_orders.delay_alert_sent_at` migration (`0002_smart_eta.sql`), `GET /api/orders/eta-accuracy`, and idempotent `POST /api/orders/check-delays` (`eta.service.ts`).
- Smart ETA Accuracy Report & Delay Scan controls in `OwnerReportsPage.tsx`.

## [feat-01-plate-scanner] - Number-Plate Scanner & Feature Flags

### Added
- `parseScannedPlateText` with Indian standard, BH-series, legacy, two-line plate parsing and O/0, I/1, B/8 confusion suggestions (`packages/shared`).
- `business_settings.feature_flags` migration (`0001_feature_flags.sql`) + `GET/PUT /api/settings/features` and Settings → Features UI toggles (`OwnerSettingsPage.tsx`).
- `PlateScannerModal` wired into `StaffRegisterPage.tsx` (camera/photo capture, OCR parsing, candidate selection, manual confirm, arrival photo attachment).

## [1.5.0-phase4] - Intelligence, DPDP Privacy & Full Verification

### Added
- India DPDP Act 2023 customer data export (`GET /api/customers/:id/dpdp-export`) and PII anonymization with consent revocation & audit logging (`POST /api/customers/:id/dpdp-anonymize`) in `customers.service.ts` / `customers.routes.ts`.
- DPDP & RBAC integration test in `apps/api/src/__tests__/intelligence-and-security.test.ts`.

## [1.4.0-phase3] - WhatsApp Retry & Booking Reschedule

### Added
- `POST /api/whatsapp/logs/:id/retry` endpoint (`messaging.service.ts` / `messaging.routes.ts`) and `Retry Failed Send` button in `OwnerWhatsappPage.tsx`.
- Capacity-safe `PATCH /api/bookings/:id/reschedule` endpoint in `bookings.service.ts` / `bookings.routes.ts`.
- Integration tests in `apps/api/src/__tests__/phase3-enhancements.test.ts`.

## [1.3.0-phase2] - Finance, Invoices & Reporting Enhancements

### Added
- Printable A4 GST Tax Invoice & 58mm/80mm Thermal Receipt modal (`InvoicePrintModal.tsx`) with exact-amount UPI payment link and native share/text download, wired into `OwnerFinancePage.tsx`.
- Replaced Phase 1 static stubs on `/api/financial/reports` and `/api/salaries` in `apps/api/src/app.ts` with live `financeService.getFinancialSummary` and `peopleService.listSalaryTransactions` queries.
- Unit tests in `apps/web/src/__tests__/finance-ui.test.tsx`.

## [1.2.0-phase1] - Operations Core Enhancements

### Added
- Pre-wash zone-based damage annotation workflow in `StaffRegisterPage.tsx` (clickable vehicle zones, quick defect tags, custom notes, wired to `quickCheckInOrderSchema`).
- Desktop Kanban drag-and-drop and touch-friendly `Move` status transition modal in `OwnerOrdersBoardPage.tsx` backed by `ORDER_STATUS_TRANSITIONS`.
- UI unit tests in `apps/web/src/__tests__/operations-ui.test.tsx`.

## [1.1.0-phase0] - Audit, Safety & Foundation

### Added
- Comprehensive requirements-to-code Feature Inventory & Gap Audit (`docs/FEATURE_INVENTORY.md`).
- OpenAPI 3.1 specification (`apps/api/src/config/openapi.ts`) served at `GET /api/openapi.json` with integration test coverage.
- Global React `ErrorBoundary` (`apps/web/src/components/layout/ErrorBoundary.tsx`), accessible `PermissionDeniedPage` (403) and `NotFoundPage` (404), and Framer Motion `MotionConfig reducedMotion="user"` in `App.tsx`.
- Phase 0 UI foundation and accessibility unit tests (`apps/web/src/__tests__/foundation.test.tsx`).

## [1.0.0] - Phase 5: Owner Intelligence, Multi-branch Readiness, Hardening & Deployment

### Added
- Owner BI Analytics (`Recharts` Revenue vs Expenses, Popular Packages, CSV export) and Automated Daily Business Report (Workflow 6).
- Owner-only AI Business Assistant using whitelisted read-only analytics tools with audit logging.
- Multi-branch management & consolidated reporting (`/api/branches`).
- Waiting-Lounge TV Board (`/lounge`).
- Production Dockerfiles (`apps/api/Dockerfile`, `apps/web/Dockerfile`), `docker/docker-compose.prod.yml`, GitHub Actions CI (`.github/workflows/ci.yml`), and production/security/user documentation (`docs/deployment.md`, `docs/security.md`, `docs/user-guides.md`).

## [0.4.0] - Phase 4: Retention, People Intelligence, Inventory and Growth

### Added
- Automated 14-day / 21-day Reminder Scheduler with cancel-on-return, opt-out checks, monthly marketing frequency caps, duplicate protection, and funnel analytics.
- CRM Segmentation (`New`, `Regular`, `VIP`, `Overdue 21d+`, `Lost 60d+`), transactional anti-duplicate Coupons, Loyalty Ledger (6 washes = 1 free), and Capacity-aware Bookings.
- Employee Performance analytics (task-level credit & rework count) and Salary management with auto-posting to business expenses.
- Inventory management with low-stock alerts, stock adjustments, and valuation, plus Complaint Resolution.

## [0.3.0] - Phase 3: WhatsApp, Customer Experience, Billing and Finance

### Added
- `MessagingProvider` interface with official WhatsApp Cloud API v21.0 provider & Mock/Test Simulator.
- Bilingual (English + Malayalam) template manager, consent & quiet-hours enforcement, webhook signature verification, and two-way `STATUS` / `STOP` / `START` handling.
- Ready for Pickup button with 8-second Undo delay, idempotency keys, and real delivery tracking.
- Tokenized bilingual Customer Status Page (`/status/:token`) with live bay progress, UPI payment URI, and 5-star Google review / private complaint routing.
- Digital GST Invoices (gap-free Indian FY numbering, 9% CGST + 9% SGST split), Payments, Refunds, Cash Drawer sessions, Expenses, and derived integer-paise P&L (`docs/accounting.md`).

## [0.2.0] - Phase 2: Operations Core

### Added
- Customer CRM & Vehicle registry with Indian plate normalization, duplicate detection, and returning-vehicle lookup ("Welcome back, visit #N").
- Owner-managed Service Packages & per-category versioned pricing.
- Quick Vehicle Check-In & Service Order creation with queue-aware ETA, key-tag, and valuables checklist.
- Strict 9-stage Order Status State Machine (`job_status_history`), task-level employee assignments (`job_assignments`, `job_tasks`), and least-loaded assignee recommendation.
- Quality Control checklist with fail-and-return rework tracking.
- Staff Attendance (check-in/out, late & overtime tracking, leave requests, immutable history, owner audit-logged corrections).
- IndexedDB Offline Outbox + idempotent `/api/sync/outbox` batch replay.
- Socket.IO branch/role-scoped real-time layer, Owner Live Bay/Kanban/List Board, and Mobile-First Staff Portal.

## [0.1.0] - Phase 1: Foundation, Design System, Security Base, Public Website

### Added
- Monorepo setup (`apps/web`, `apps/api`, `packages/shared`, `docs`, `docker`) with strict TypeScript, ESLint, Prettier, and Husky.
- Architecture, ER diagram, implementation roadmap, UI page structure, and RBAC permission matrix documentation.
- Complete normalized PostgreSQL schema (50+ tables) with Drizzle ORM, migrations, and realistic Kerala car wash dev seed.
- Authentication system with Argon2 password hashing, short-lived JWT access tokens, rotating refresh tokens in httpOnly cookies, login throttling, forced first-login password change, session management/revocation, and Owner TOTP 2FA.
- Central RBAC permission middleware and append-only audit log infrastructure.
- Employee management and business settings APIs & UI.
- Car Wash Design System (light/dark/outdoor modes, wash tunnel launch loader, inline loaders, soap-film skeletons, squeegee pull-to-refresh, custom SVG icon & vehicle silhouette set, `/design` showcase).
- Public website with scroll-driven wash tunnel hero, interactive WhatsApp phone preview, live packages, before/after slider, FAQ, and About page.
- Installable PWA with Workbox offline support.
