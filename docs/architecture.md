# SudsFlow System Architecture

## 1. High-Level Topology

```
                    +-----------------------------------+
                    |      Public / Customer / Staff    |
                    |      Apps (React 18 + Vite PWA)   |
                    +-----------------+-----------------+
                                      |
                         HTTPS (REST) | WSS (Socket.IO)
                                      v
+-----------------------------------------------------------------------+
|                       apps/api (Node.js + Express)                    |
|  - Helmet, Strict CORS, Rate Limiter, CSRF, Zod Request Validation    |
|  - Auth (JWT Access + Rotating httpOnly Refresh + Argon2id + TOTP)    |
|  - Central RBAC Middleware & Branch Isolation Middleware              |
|  - Idempotency Key Guard & Append-Only Audit Logger                   |
|  - Feature Modules: auth, employees, settings, orders, finance, etc.  |
+-------+-------------------------+-------------------------+-----------+
        |                         |                         |
        v                         v                         v
+---------------+       +-------------------+     +---------------------+
| PostgreSQL 16 |       | Redis 7 + BullMQ  |     | External Providers  |
| (Drizzle ORM) |       | - Reminders       |     | - WhatsApp Cloud API|
| - 50+ tables  |       | - Retry Queues    |     | - S3 / Local Signed |
| - ACID Txns   |       | - Daily Reports   |     | - SES / Mock Email  |
+---------------+       +-------------------+     +---------------------+
```

## 2. Monorepo & Layering

- `packages/shared`: Single source of truth for Zod validation schemas, TypeScript domain types, RBAC permission keys, Indian vehicle plate normalizers, E.164 phone formatters, and INR paise currency helpers.
- `apps/api`: Clean modular architecture (`routes -> controller -> service -> repository`). Business logic lives **only** in services. Controllers handle HTTP parsing/response envelopes; repositories encapsulate Drizzle queries.
- `apps/web`: Feature-organized React 18 SPA/PWA with TanStack Query for server state, Zustand for auth/theme/UI state, IndexedDB outbox for offline staff operations, and Framer Motion for the Car Wash Design Language.

## 3. Security & Data Integrity

1. **Integer Paise**: All monetary values (`amount_paise`, `subtotal_paise`, `tax_paise`, `salary_paise`) are stored as `INTEGER` / `BIGINT` in paise. Floating-point math is forbidden for money.
2. **Backend RBAC**: Every protected route passes `authenticate -> enforceBranchScope -> requirePermission('...')`.
3. **Append-Only Audit Log**: `audit_logs` has no UPDATE/DELETE endpoints and is protected at the service/DB layer.
4. **Idempotency**: Critical mutations (`ready-for-pickup`, `payments`, `invoices`, `campaigns`, offline outbox sync) require an `Idempotency-Key` header/field stored in `outbox_events` / `idempotency_keys`.
5. **Real-time Scoping**: Socket.IO rooms are scoped by `branch:{branchId}:owner` and `branch:{branchId}:staff` so sensitive financial events never broadcast to staff sockets.
