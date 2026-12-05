# SudsFlow: Car Wash Business OS

> **Your car's ready. Without the phone call.**

A commercial-grade, offline-capable Car Wash Business OS built for car wash studios in Kerala, India. Designed with a custom Car Wash Design Language, strict RBAC, integer-paise accounting, official WhatsApp Cloud API integration, automated retention reminders, and live WebSocket operations.

## Architecture

```
+-----------------------+        REST + WebSocket        +-----------------------+
|   apps/web (PWA)      | <----------------------------> |   apps/api (Node/TS)  |
|   React 18 + Vite     |        JWT + httpOnly Cookie   |   Express + Socket.IO |
|   Tailwind + Framer   |                                |   Zod + RBAC + Audit  |
+-----------------------+                                +-----------+-----------+
           |                                                         |
           v                                           +-------------+-------------+
+-----------------------+                              |                           |
|  IndexedDB Outbox     |                              v                           v
|  (Offline Staff Sync) |                   +--------------------+      +--------------------+
+-----------------------+                   | PostgreSQL (Drizzle)|     | Redis + BullMQ     |
                                            | (or PGlite local)  |      | (Reminders, Jobs)  |
                                            +--------------------+      +--------------------+
```

## Monorepo Structure

- `apps/web` — React 18, Vite, TypeScript, Tailwind CSS, Framer Motion, TanStack Query, Zustand, i18next, PWA
- `apps/api` — Node.js, Express, TypeScript, Drizzle ORM (PostgreSQL), Socket.IO, BullMQ, Pino, Argon2
- `packages/shared` — Shared Zod schemas, Indian vehicle plate & E.164 phone validators, INR paise formatters, permission matrix, constants
- `docs/` — Architecture, ER diagram, UI page structure, RBAC permissions, accounting rules, roadmap
- `docker/` — Docker Compose for PostgreSQL 16 and Redis 7

## Quick Start (Local Development)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run database migrations and seed demo data:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Start both API and Web dev servers:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start API (`:4000`) and Web (`:5173`) concurrently
- `npm run build` — Build shared, api, and web packages
- `npm run test` — Run all unit and API tests (Vitest + Supertest)
- `npm run lint` — Run ESLint across the monorepo
- `npm run typecheck` — Strict TypeScript check across all workspaces
- `npm run db:migrate` — Run Drizzle PostgreSQL migrations
- `npm run db:seed` — Seed realistic Kerala car wash demo data (dev/demo only)

## Roadmap

- **Phase 1 (`v0.1`)**: Foundation, Car Wash Design System, Full PostgreSQL Schema, Auth & RBAC, Audit Log, Employee & Settings, Public Website & About Page, PWA
- **Phase 2 (`v0.2`)**: Operations Core — Customers, Vehicles, Packages, Service Orders, State Machine, QC, Live Board, Attendance, Offline Outbox, WebSockets
- **Phase 3 (`v0.3`)**: WhatsApp Cloud API + Simulator, Ready for Pickup flow, Bilingual Customer Status Page, Payments, GST Invoices, Expenses, Feedback
- **Phase 4 (`v0.4`)**: Retention & Growth — BullMQ Reminders, CRM Segments, Campaigns, Loyalty, Appointments, Employee Performance, Salaries, Inventory
- **Phase 5 (`v1.0`)**: Owner Intelligence, P&L Exports, Daily Reports, AI Business Assistant, Multi-branch Readiness, Hardening & Deployment
