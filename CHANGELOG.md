# Changelog

All notable changes to **SudsFlow: Car Wash Business OS** are documented in this file.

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
