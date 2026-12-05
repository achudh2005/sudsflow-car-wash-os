# SudsFlow Security Architecture

1. **Authentication & Sessions**:
   - Passwords hashed with **Argon2id**.
   - Short-lived JWT access tokens (`15m`) + rotating `httpOnly`, `SameSite=Lax` refresh tokens stored hashed (SHA-256) in `user_sessions`.
   - Login throttling locks accounts for 15 minutes after 5 failed attempts.
   - Owner **TOTP 2FA** (`otplib`) and remote session revocation.
2. **Backend RBAC & Branch Isolation**:
   - Every protected route enforces `authenticate` + `requirePermission(...)`.
   - Staff tokens receive `403 ERR_FORBIDDEN` on all financial, salary, employee-management, AI assistant, settings, and audit endpoints.
3. **API Hardening**:
   - `helmet` security headers, strict `CORS_ORIGINS`, `express-rate-limit` per IP, `2mb` JSON body limit, Zod validation on every body, parameterized Drizzle ORM queries (SQLi-safe).
4. **Append-Only Audit Log**:
   - `audit_logs` has no update or delete endpoints and records logins, employee/permission changes, order status/assignments, invoices, payments, refunds, expenses, salary payouts, and AI assistant queries.
5. **WhatsApp & Customer Privacy**:
   - Official WhatsApp Cloud API only, HMAC-SHA256 webhook signature verification, unguessable `status_token` with expiry, and opt-out/quiet-hours compliance.
