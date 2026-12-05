# SudsFlow RBAC Permission Matrix

Authorization is enforced **strictly on the backend** via `requirePermission(permissionKey)` middleware after JWT verification and branch-scope resolution. Hiding UI elements is purely ergonomic and never relied upon for security.

## Roles
1. **`owner`**: Full access (`*`). Cannot be locked out of settings, audit logs, or financial data.
2. **`manager`**: Configurable operational + limited financial bundle granted by the Owner.
3. **`staff`**: Mobile-first operational access only. Explicitly blocked from all financial totals, other employees' salaries, employee account management, business settings, and audit logs.

## Permission Keys & Default Matrix

| Permission Key | Description | Owner | Manager (Default) | Staff (Default) |
| :--- | :--- | :---: | :---: | :---: |
| `dashboard:owner:read` | View Owner dashboard & live shop financial stats | ✅ | ✅ | ❌ |
| `dashboard:staff:read` | View Staff personal dashboard | ✅ | ✅ | ✅ |
| `employees:read` | View employee directory & profiles | ✅ | ✅ | ❌ |
| `employees:manage` | Create, edit, deactivate employees, reset passwords | ✅ | ❌ | ❌ |
| `employees:permissions` | Assign roles & granular permissions | ✅ | ❌ | ❌ |
| `attendance:self` | Check-in/out & view own attendance | ✅ | ✅ | ✅ |
| `attendance:manage` | View all attendance, approve leaves, audit-logged edits | ✅ | ✅ | ❌ |
| `salary:read` | View salary configurations & payouts | ✅ | ❌ | ❌ |
| `salary:manage` | Configure salaries, pay, advances, commissions | ✅ | ❌ | ❌ |
| `customers:read` | Search & view customer profiles & wash history | ✅ | ✅ | ✅ |
| `customers:write` | Register & update customers | ✅ | ✅ | ✅ |
| `vehicles:read` | Search & view vehicles | ✅ | ✅ | ✅ |
| `vehicles:write` | Register & update vehicles | ✅ | ✅ | ✅ |
| `orders:read` | View service orders & queue | ✅ | ✅ | ✅ |
| `orders:create` | Check-in vehicle & create service order | ✅ | ✅ | ✅ |
| `orders:update_status` | Advance washing status & upload photos | ✅ | ✅ | ✅ |
| `orders:assign` | Assign employees & tasks to orders | ✅ | ✅ | ❌ |
| `orders:quality_check` | Perform quality inspection checklist | ✅ | ✅ | ✅ |
| `orders:ready_pickup` | Tap Ready for Pickup & trigger WhatsApp | ✅ | ✅ | ✅ |
| `orders:ready_override` | Override QC gate for Ready for Pickup | ✅ | ✅ | ❌ |
| `orders:deliver` | Record vehicle delivery | ✅ | ✅ | ✅ |
| `packages:read` | View service packages & pricing | ✅ | ✅ | ✅ |
| `packages:manage` | Create/edit packages, add-ons, prices | ✅ | ❌ | ❌ |
| `payments:read` | View payment records | ✅ | ✅ | ❌ |
| `payments:record` | Record customer payments | ✅ | ✅ | ❌ |
| `payments:refund` | Issue refunds | ✅ | ❌ | ❌ |
| `finance:reports` | View P&L, revenue, financial reports | ✅ | ❌ | ❌ |
| `expenses:manage` | Create & manage business expenses | ✅ | ❌ | ❌ |
| `inventory:read` | View stock & low-stock alerts | ✅ | ✅ | ❌ |
| `inventory:manage` | Add items, purchases, adjustments | ✅ | ✅ | ❌ |
| `whatsapp:manage` | View logs, templates, campaigns, inbox | ✅ | ✅ | ❌ |
| `ai:assistant` | Query AI Business Assistant | ✅ | ❌ | ❌ |
| `audit:read` | View & export append-only audit logs | ✅ | ❌ | ❌ |
| `settings:read` | View business settings | ✅ | ✅ | ❌ |
| `settings:manage` | Update business profile, hours, branding, 2FA | ✅ | ❌ | ❌ |

## Automated Enforcement Guarantees
- Every owner-only endpoint returns `403 Forbidden` (`ERR_FORBIDDEN`) when called with a Staff token.
- Staff endpoints scope queries to `req.user.id` where personal history is returned (e.g., own attendance, own work history).
- All list and detail queries include `branch_id = req.branchId` isolation.
