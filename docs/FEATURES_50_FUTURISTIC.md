# SudsFlow 50 Futuristic Features (Features 21–70)

All 50 features are organized across **Batch 3 (21–35)**, **Batch 4 (36–50)**, and **Batch 5 (51–70)**, with additive PostgreSQL migrations (`0018_futuristic_suite.sql`), backend RBAC, Zod validation, audit logging, pure engines in `@sudsflow/shared`, owner-controlled feature toggles in `Settings → Features`, and automated tests.

## Batch 3: Futuristic Customer Experience & Smart AI Studio (Features 21–35)
- **Tag:** `feat-batch3-21-35-ai-cx`
- **Tests:** `packages/shared/src/__tests__/futuristic.test.ts`, `apps/api/src/__tests__/futuristic-cx.test.ts`

| # | Feature | API / Engine | UI Location | Feature Flag |
|---|---|---|---|---|
| 21 | AI Paint & Swirl Analyzer | `POST /api/cx/paint-scan`, `analyzePaintCondition` | `StaffRegisterPage.tsx` | `aiPaintAnalyzer` |
| 22 | Care Profile Paint-Aware Guidance | `analyzePaintCondition` + `careProfile` | `StaffRegisterPage.tsx` | `aiPaintAnalyzer` |
| 23 | Voice-First Hands-Free Check-In | `POST /api/cx/voice-parse`, `parseVoiceWashCommand` | `VoiceCheckInButton.tsx` (`StaffRegisterPage.tsx`) | `voiceCheckIn` |
| 24 | 48h Weather-Aware Rain Guarantee | `POST /api/public/cx/rain-guarantee` | `CustomerStatusPage.tsx` | `rainGuarantee` |
| 25 | One-Tap Crew Tipping | `POST /api/public/cx/tip`, `GET /api/cx/tips` | `CustomerStatusPage.tsx` | `crewTips` |
| 26 | Subscription Wash Passes | `GET/POST /api/cx/passes`, `POST /api/cx/passes/:id/redeem` | Backend + Owner CRM | `washPasses` |
| 27 | Valet Pickup/Drop Live OTP Tracker | `POST /api/cx/valet`, `POST /api/cx/valet/:id/verify`, `GET /api/public/cx/valet/:token` | `CustomerStatusPage.tsx` | `valetTracker` |
| 28 | Real-Data Eco & Water Savings | `GET /api/public/cx/eco`, `computeEcoSavings` | `CustomerStatusPage.tsx` | `publicEcoBoard` |
| 29 | 4-Language Customer Status (EN/ML/HI/TA) | `GET /api/public/cx/translations/:lang`, `CUSTOMER_TRANSLATIONS` | `CustomerStatusPage.tsx` | Always ON |
| 30 | Family & Household Shared Wallet | `GET /api/cx/wallet/:customerId`, `POST /api/cx/wallet/:customerId/adjust` | Backend + Owner CRM | `householdWallet` |
| 31 | Interactive Package Recommender | `POST /api/cx/recommend-package`, `recommendPackage` | `StaffRegisterPage.tsx` | `aiPaintAnalyzer` |
| 32 | Smart Plate Normalization on Voice | `normalizeIndianPlate` + `parseVoiceWashCommand` | `VoiceCheckInButton.tsx` | `voiceCheckIn` |
| 33 | Customer Milestone Celebrations | `GET /api/public/cx/celebration/:statusToken` | `CustomerStatusPage.tsx` | Always ON |
| 34 | Gloss & Cleanliness Delta Scorer | `POST /api/cx/gloss-score`, `computeGlossDelta` | Backend + QC | Always ON |
| 35 | Lounge Wi-Fi & Comfort Card | `GET /api/public/cx/lounge` | `CustomerStatusPage.tsx` | Always ON |

## Batch 4: Next-Gen Operations, Bay Telemetry & Staff Superpowers (Features 36–50)
- **Tag:** `feat-batch4-36-50-smart-ops`
- **Tests:** `apps/api/src/__tests__/futuristic-ops.test.ts`

| # | Feature | API / Engine | UI Location | Feature Flag |
|---|---|---|---|---|
| 36 | Live Bay Sensor Telemetry & Alerts | `GET/POST /api/ops-pro/telemetry` | Operations & Telemetry | `bayTelemetry` |
| 37 | Automated Chemical Dilution & Dosing | `POST /api/ops-pro/chemical-dosage`, `computeChemicalDosage` | `StaffDashboardPage.tsx` | `chemicalDosage` |
| 38 | Wet-Glove Tap Mode | `size="staff"` adaptive toggle | `StaffDashboardPage.tsx` | `outdoorGloveMode` |
| 39 | Staff Fatigue & Wellness Monitor | `POST /api/ops-pro/staff-workload`, `computeStaffWorkloadScore` | Backend Workforce | Always ON |
| 40 | Shift Swap Marketplace | `GET/POST /api/ops-pro/shift-swaps`, `POST /api/ops-pro/shift-swaps/:id/claim` | Staff & Attendance | `shiftSwaps` |
| 41 | NFC / QR Key Rack Locator | `GET/POST /api/ops-pro/key-rack` | Operations & Queue | Always ON |
| 42 | Sunlight High-Contrast Mode | High-contrast filter toggle | `StaffDashboardPage.tsx` | `outdoorGloveMode` |
| 43 | Low-PSI & Foam-Ratio Audit Alerts | Automatic audit log on threshold breach | Audit Logs | `bayTelemetry` |
| 44 | Self-Claim Shift Guardrail | Prevents claiming own shift swap | Shift Swap API | `shiftSwaps` |
| 45 | Dynamic Optimal Bay Balancer | `GET /api/ops-pro/optimal-bay`, `recommendOptimalBay` | `OwnerOrdersBoardPage.tsx` | Always ON |
| 46 | Bay Active-Load Comparison | Per-bay active job count breakdown | `OwnerOrdersBoardPage.tsx` | Always ON |
| 47 | Low-Stock Supplier Reorder PO Drafts | `GET /api/ops-pro/reorder-drafts` | Inventory & Reports | Always ON |
| 48 | Live Bottleneck & Queue-Drain Simulator | `POST /api/ops-pro/simulate-bottleneck`, `simulateQueueDrain` | `OwnerOrdersBoardPage.tsx` | Always ON |
| 49 | Digital SOP Guides per Stage | `GET /api/ops-pro/sops` | Staff Operations | Always ON |
| 50 | Multi-Bay Capacity & Outbox Resilience | Outbox sync + bay balancing | `StaffDashboardPage.tsx` | Always ON |

## Batch 5: Autonomous Retention, EV/Fleet & Enterprise Ecosystem (Features 51–70)
- **Tag:** `feat-batch5-51-70-fleet-eco`
- **Tests:** `apps/api/src/__tests__/futuristic-enterprise.test.ts`

| # | Feature | API / Engine | UI Location | Feature Flag |
|---|---|---|---|---|
| 51 | EV High-Voltage Safety Protocol | `GET /api/enterprise/ev-safety` | Staff & Safety | `evSafetyMode` |
| 52 | Corporate & Taxi Fleet Portal | `GET/POST /api/enterprise/fleets` | Owner CRM & Fleet | `fleetPortal` |
| 53 | Fleet GSTIN & Monthly Credit Tracking | `fleet_accounts` table + audit trail | Owner Fleet | `fleetPortal` |
| 54 | Ceramic Coating Warranty Tracker | `GET/POST /api/enterprise/warranties` | Owner Vehicles | `ceramicWarranty` |
| 55 | Dynamic Peak / Off-Peak Pricing | `POST /api/enterprise/dynamic-pricing`, `computeDynamicPriceMultiplier` | Pricing & Orders | `dynamicPricing` |
| 56 | Viral Referral Tree Summary | `GET /api/enterprise/referrals` | Owner Growth | Always ON |
| 57 | AI Review Reply Assistant | `POST /api/enterprise/review-reply` | Owner Feedback | Always ON |
| 58 | Empathetic Recovery Drafts (< 4★) | Rating-aware draft tone switching | Owner Feedback | Always ON |
| 59 | AI Customer Churn Radar | `GET /api/enterprise/churn-radar`, `computeChurnRisk` | `OwnerReportsPage.tsx` | `churnRadar` |
| 60 | Multi-Branch Benchmark Leaderboard | `GET /api/enterprise/branch-benchmarks` | `OwnerReportsPage.tsx` | `multiBranchBenchmarks` |
| 61 | EOD Owner Digest | `GET /api/enterprise/eod-digest` | Owner Reports | Always ON |
| 62 | GSTR-1 & Tally JSON Export | `GET /api/enterprise/gstr1-export` | `OwnerReportsPage.tsx` | `gstTallyExport` |
| 63 | One-Click Tally JSON Download/Share | `shareOrDownloadTextFile` integration | `OwnerReportsPage.tsx` | `gstTallyExport` |
| 64 | Partner Cross-Promo Vouchers | `GET/POST /api/enterprise/partner-vouchers` | Owner Growth | Always ON |
| 65 | Owner-Only Churn & Finance RBAC | Enforced via `requirePermission` | Backend Security | Always ON |
| 66 | Warranty Inspection Scheduling | Auto 180-day next inspection date | `coating_warranties` | `ceramicWarranty` |
| 67 | Owner Voice KPI Query | `POST /api/enterprise/voice-kpi` | Owner Dashboard | Always ON |
| 68 | Backup & DB Health Heartbeat | `GET /api/enterprise/backup-heartbeat` | Owner Settings | Always ON |
| 69 | Cross-Branch Revenue Aggregation | SQL aggregate across branches | `OwnerReportsPage.tsx` | `multiBranchBenchmarks` |
| 70 | Public Eco Transparency Board | `GET /api/public/studio-metrics` | `HomePage.tsx` | `publicEcoBoard` |
