# SudsFlow: 5-Phase Implementation Roadmap

## Phase 1: Foundation, Design System, Security Base, Public Website (`v0.1`)
- **Monorepo & Tooling**: npm workspaces (`apps/web`, `apps/api`, `packages/shared`), strict TypeScript, ESLint, Prettier, Husky, Zod env validation, Docker Compose (Postgres 16 + Redis 7), `/api/health`.
- **Car Wash Design System**: Semantic light/dark/outdoor tokens, wash tunnel launch loader, inline loaders, soap-film skeletons, squeegee pull-to-refresh, custom SVG icon & vehicle silhouette library, `/design` showcase page.
- **Full PostgreSQL Schema**: Normalized Drizzle schema covering all 50+ tables across branches, RBAC, employees, CRM, vehicles, orders, QC, billing, inventory, loyalty, WhatsApp, reminders, and append-only audit logs, plus dev/demo seed.
- **Auth & RBAC**: Argon2id hashing, short-lived JWT access + rotating httpOnly refresh tokens, login throttling, forced first-login password change, session revocation, Owner TOTP 2FA, central permission middleware, automated RBAC isolation tests.
- **Core Admin & Public**: Employee CRUD & permission assignment, Business Settings & About Car Wash editor, App Shell (Owner sidebar, Staff mobile bottom nav, Cmd+K palette), Public Website + About Achudh Shaji page, PWA manifest & service worker.

## Phase 2: Operations Core (`v0.2`)
- Customer & Vehicle CRM with Indian plate normalization (`KL 05 AB 1234`, `22 BH 1234 AA`), duplicate detection, and visit history.
- Owner-managed Service Packages & Add-ons with per-category versioned pricing.
- Quick Vehicle Registration & Service Order creation (offline-capable) with key-tag QR and damage annotation.
- Strict 9-stage Order Status State Machine (`job_status_history`), task-level employee assignments (`job_assignments`, `job_tasks`), and workload recommendation.
- Vehicle photography (before/after/damage) with signed private URLs and drag slider.
- Quality Control checklist with fail-and-return rework tracking.
- Live Job Board (Bay, Kanban, List), Staff Attendance (check-in/out, breaks, leaves, immutable logs), IndexedDB Offline Outbox + Sync, and Socket.IO Real-Time Owner Overview.

## Phase 3: WhatsApp, Customer Experience, Billing & Finance (`v0.3`)
- `MessagingProvider` abstraction, official WhatsApp Cloud API integration, Mock/Test provider + in-app WhatsApp Simulator.
- Bilingual (English + Malayalam) Template Manager & Consent Compliance (opt-in/out, quiet hours, STOP/START).
- One-tap **Ready for Pickup** flow with idempotency keys, 8s Undo delay, webhook delivery tracking, retry queue, and failure alerts.
- Tokenized Bilingual Customer Status Page (live car animation, timeline, UPI QR payment, before/after photos, loyalty, rebook).
- Payments (Cash, UPI QR, Card, Bank, Gateway, Partial, Advance, Refund), Cash Drawer sessions, GST Invoices (A4/thermal PDF + WhatsApp share), Expenses, Accounting Rules unit tests, and Feedback/Google Review routing.

## Phase 4: Retention, People Intelligence, Inventory & Growth (`v0.4`)
- BullMQ Automated Reminder Scheduler (Day 14 & Day 21 defaults, cancel-on-return, frequency caps, funnel analytics).
- CRM Segmentation, Offers/Coupons (transactional anti-duplicate redemption), Campaigns, Loyalty & Memberships, Appointments & Capacity.
- Employee Performance Analytics (task-level credit), Salary & Commission Management (auto-posting to expenses).
- Inventory Management (purchases, suppliers, per-wash consumable deduction, low-stock alerts) & Complaint Resolution workflow.

## Phase 5: Owner Intelligence, Multi-Branch, Hardening & Deployment (`v1.0`)
- Full Owner BI Charts, P&L Statements (PDF/Excel), Automated Daily Closing Report.
- AI Business Assistant (whitelisted read-only analytics tools, audit-logged).
- Multi-branch middleware & isolation tests, Audit Log Viewer, Backup/Restore, Bonus modules (TV lounge board, PUC/insurance alerts, fleet accounts).
- Security hardening, load testing (500 concurrent jobs), Playwright E2E, axe accessibility, Lighthouse 90+ optimization, AWS/Docker CI/CD & full documentation.
