# SudsFlow Screen Map (`pre-redesign`)

## 1. Public Website & Customer Surfaces
- `/` — `HomePage`: Hero, 4-step story, Bento features, Live DB packages, Before/After drag slider, FAQ, Footer
- `/about` — `AboutPage`: Owner-editable studio story + Achudh Shaji developer profile
- `/status/:token` — `CustomerStatusPage`: Bilingual EN/ML live tracker, UPI pay CTA, 5-star feedback/Google review routing
- `/lounge` — `LoungeBoardPage`: Waiting-lounge TV display

## 2. Shared Auth & Design System
- `/login` — `LoginPage`: Unified Owner/Staff login, TOTP 2FA, forced password change, Server URL config, Dev quick-fill
- `/forgot-password` — `ForgotPasswordPage`: WhatsApp/Email OTP reset
- `/design` — `DesignSystemPage`: Token & component documentation

## 3. Staff Mobile-First App (`/staff/*`)
- `/staff` — `StaffDashboardPage`: Sync status, Quick Check-In CTA, Queue/QC shortcuts, My Assigned Jobs
- `/staff/register` — `StaffRegisterPage`: Plate lookup, category silhouettes, package selection, bay/key tag, valuables
- `/staff/queue` — `StaffQueuePage`: Active vehicle queue, status advance, `ReadyForPickupButton`, delivery
- `/staff/qc` — `StaffQcPage`: 6-point QC checklist, Pass / Fail & Return
- `/staff/attendance` — `StaffAttendancePage`: Shift check-in/out, leave request, history
- `/staff/profile` — `StaffProfilePage`: Outdoor mode, left-hand mode, active session revocation

## 4. Owner & Manager App (`/owner/*`)
- `/owner` — `OwnerDashboardPage`: Live bay counts, staff present, activity feed
- `/owner/orders` — `OwnerOrdersBoardPage`: Kanban / Bay / List views + least-loaded staff assignment
- `/owner/customers` — `OwnerCustomersPage`: CRM directory & segments
- `/owner/packages` — `OwnerPackagesPage`: Versioned packages & pricing
- `/owner/finance` — `OwnerFinancePage`: Derived P&L, GST invoices, payments, expenses
- `/owner/whatsapp` — `OwnerWhatsappPage`: Cloud/Simulator status, delivery logs, EN/ML templates
- `/owner/reminders` — `OwnerRemindersPage`: 14/21-day reminder rules, funnel & jobs
- `/owner/growth` — `OwnerGrowthPage`: Segments, coupons, loyalty leaderboard
- `/owner/people` — `OwnerPeoplePage`: Task-level employee performance & salary payouts
- `/owner/inventory` — `OwnerInventoryPage`: Stock, low-stock alerts, adjustments
- `/owner/reports` — `OwnerReportsPage`: Daily summary, Recharts revenue vs expense, CSV export
- `/owner/assistant` — `OwnerAssistantPage`: Read-only whitelisted AI Business Assistant
- `/owner/employees` — `OwnerEmployeesPage`: Team directory & account creation
- `/owner/attendance` — `OwnerAttendancePage`: Daily check-ins & leave approvals
- `/owner/audit` — `OwnerAuditPage`: Immutable audit log viewer
- `/owner/settings` — `OwnerSettingsPage`: Studio profile, GSTIN, UPI ID, About story, Owner 2FA
