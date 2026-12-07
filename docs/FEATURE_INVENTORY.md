# SudsFlow Requirements-to-Code Feature Inventory & Gap Audit

> **Status Legend**:
> - **Existing and verified** — Implemented in codebase and covered by passing baseline tests/checks.
> - **Improved** — Existing implementation enhanced for reliability, UX, security, or completeness.
> - **Newly implemented** — Added during this mandate.
> - **Intentionally deferred** — Deferred with explicit rationale.

---

## Phase 0 — Audit, Safety & Foundation

| Area | Status | Location / Notes |
|---|---|---|
| Monorepo (`shared`, `api`, `web`) + strict TypeScript | Existing and verified | `package.json`, `tsconfig.json`; `typecheck` passes (0 errors) |
| ESLint + Prettier + Husky | Existing and verified | `eslint.config.mjs`, `.husky/`; `npm run lint` passes (0 errors) |
| Env validation (Zod) & structured logging (`pino`) | Existing and verified | `apps/api/src/config/env.ts`, `logger.ts` |
| PostgreSQL + Drizzle ORM schema & migrations | Existing and verified | `apps/api/src/db/schema/*`, `apps/api/src/db/migrate.ts` |
| Realistic Kerala dev seed | Existing and verified | `apps/api/src/db/seed.ts` |
| Central RBAC (`requirePermission`) & branch isolation | Existing and verified | `apps/api/src/middleware/auth.ts`, `packages/shared/src/constants/permissions.ts` |
| Append-only audit log infrastructure | Existing and verified | `apps/api/src/modules/audit/*` |
| Docker & CI/CD (`ci.yml`, `android-apk.yml`, `ios-build.yml`) | Existing and verified | `docker/*`, `.github/workflows/*` |
| Design system tokens, loaders, icons, `/design` | Existing and verified | `apps/web/src/components/carwash/*`, `apps/web/src/index.css` |
| Command Palette (`Cmd/Ctrl+K`) & Toast viewport | Existing and verified | `apps/web/src/components/layout/CommandPalette.tsx`, `ui.tsx` |
| Feature Inventory & Gap Audit | Newly implemented | `docs/FEATURE_INVENTORY.md` |
| Global React `ErrorBoundary`, `PermissionDeniedPage`, `NotFoundPage` | Newly implemented | `ErrorBoundary.tsx`, `StatusFallbackPages.tsx`, `App.tsx` |
| `prefers-reduced-motion` CSS & motion guard | Improved | `index.css` + `MotionConfig reducedMotion="user"` in `App.tsx` |
| OpenAPI 3.1 specification + `/api/openapi.json` | Newly implemented | `apps/api/src/config/openapi.ts`, `GET /api/openapi.json` |
| Remove Phase 1 placeholder stubs in `app.ts` | Improved | `/api/financial/reports` -> `financeService.getFinancialSummary`; `/api/salaries` -> `peopleService.listSalaryTransactions` |

---

## Phase 1 — Operations Core

| Area | Status | Location / Notes |
|---|---|---|
| Customer CRM & Indian plate normalization + duplicate detection | Existing and verified | `apps/api/src/modules/customers/*`, `vehicles/*`, `packages/shared/src/utils/india.ts` |
| Quick Check-In, Queue-aware ETA, key-tag, valuables checklist | Existing and verified | `apps/api/src/modules/orders/*`, `StaffRegisterPage.tsx` |
| Strict 9-stage Order Status State Machine & `job_status_history` | Existing and verified | `packages/shared/src/constants/orders.ts`, `orders.service.ts` |
| Task-level employee assignment & least-loaded recommender | Existing and verified | `orders.service.ts` |
| Quality Control checklist & fail-and-return rework loop | Existing and verified | `orders.service.ts`, `StaffQcPage.tsx` |
| Staff Attendance (check-in/out, late/OT, leave, corrections) | Existing and verified | `apps/api/src/modules/attendance/*`, `StaffAttendancePage.tsx`, `OwnerAttendancePage.tsx` |
| IndexedDB Offline Outbox + `/api/sync/outbox` idempotent replay | Existing and verified | `apps/web/src/lib/outbox.ts`, `apps/api/src/modules/sync/*` |
| Socket.IO real-time updates + Owner Bay/Kanban/List Board | Existing and verified | `apps/api/src/realtime/socket.ts`, `OwnerOrdersBoardPage.tsx` |
| Damage annotation workflow, photo before/after slider, mobile swipe/bottom-sheet board | Improved | `StaffRegisterPage.tsx` damage zone annotation; `OwnerOrdersBoardPage.tsx` Kanban drag-and-drop & Move status modal; `BeforeAfterSlider` in `HomePage.tsx` |

---

## Phase 2 — Payments, Invoices, Finance & Reports

| Area | Status | Location / Notes |
|---|---|---|
| Service packages & per-category versioned pricing | Existing and verified | `apps/api/src/modules/packages/*`, `OwnerPackagesPage.tsx` |
| Gap-free Indian FY GST Invoices (CGST/SGST 9%+9%), Payments, Refunds | Existing and verified | `apps/api/src/modules/finance/*`, `packages/shared/src/utils/accounting.ts` |
| Cash drawer sessions, Expenses, Derived integer-paise P&L | Existing and verified | `finance.service.ts`, `OwnerFinancePage.tsx` |
| Salaries & auto-posting to expenses | Existing and verified | `apps/api/src/modules/people/*`, `OwnerPeoplePage.tsx` |
| Inventory management & low-stock alerts | Existing and verified | `apps/api/src/modules/inventory/*`, `OwnerInventoryPage.tsx` |
| Printable A4 & 58/80mm thermal invoice + UPI exact-amount QR + Excel/CSV export | Improved | `InvoicePrintModal.tsx` (A4, 80mm, 58mm thermal + UPI URI + share/download) wired in `OwnerFinancePage.tsx`; CSV export in `OwnerReportsPage.tsx` |

---

## Phase 3 — WhatsApp, Customer Experience & Retention

| Area | Status | Location / Notes |
|---|---|---|
| `MessagingProvider` abstraction (Cloud API v21.0 + Mock) | Existing and verified | `apps/api/src/modules/messaging/*` |
| Bilingual EN/ML templates, consent/quiet-hours, webhook & `STOP`/`START` | Existing and verified | `messaging.service.ts`, `OwnerWhatsappPage.tsx` |
| Ready for Pickup button with 8s Undo & idempotency | Existing and verified | `ReadyForPickupButton.tsx` |
| Tokenized Customer Status Page (`/status/:token`) | Existing and verified | `apps/api/src/modules/public/status.routes.ts`, `CustomerStatusPage.tsx` |
| 14/21-day Reminders, Coupons, Loyalty Ledger, Capacity Bookings | Existing and verified | `reminders/*`, `growth/*`, `bookings/*` |
| Dead-letter retry UX & booking holiday/reschedule polish | Improved | `POST /api/whatsapp/logs/:id/retry` + `Retry Failed Send` UI in `OwnerWhatsappPage.tsx`; `PATCH /api/bookings/:id/reschedule` with bay capacity check |

---

## Phase 4 — Intelligence, Security, Mobile & Release

| Area | Status | Location / Notes |
|---|---|---|
| Owner BI Analytics, Daily Business Report, Read-only AI Assistant | Existing and verified | `reports/*`, `ai/*`, `OwnerReportsPage.tsx`, `OwnerAssistantPage.tsx` |
| Multi-branch management & Waiting-Lounge TV Board | Existing and verified | `branches/*`, `LoungeBoardPage.tsx` |
| Auth (Argon2, JWT + rotating httpOnly refresh, throttling, 2FA, sessions) | Existing and verified | `apps/api/src/modules/auth/*` |
| Capacitor native apps + Android APK/AAB + iOS IPA CI workflows | Existing and verified | `apps/web/capacitor.config.ts`, `.github/workflows/android-apk.yml`, `ios-build.yml` |
| India DPDP privacy/export/retention controls & security headers/rate limits | Improved | `GET /api/customers/:id/dpdp-export` & `POST /api/customers/:id/dpdp-anonymize` with consent revocation & audit logging; Helmet, CORS, rate-limiting |

---

## Highest-Risk Gaps Identified at Baseline
1. **No global React `ErrorBoundary`** — Any runtime render error crashes the entire UI without recovery.
2. **Silent RBAC/404 redirects in `App.tsx`** — Unauthorized or missing routes redirect without explaining permission denial or offering recovery actions.
3. **Missing `prefers-reduced-motion` support in CSS** — Animations do not respect user OS reduced-motion preferences.
4. **No OpenAPI specification** — API contract is undocumented outside code/schemas.
5. **Phase 1 placeholder stubs in `apps/api/src/app.ts`** (`/api/financial/reports`, `/api/salaries`) — Still present alongside real `finance` and `people` routers.
