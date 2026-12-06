# SudsFlow Feature Inventory (Baseline `pre-redesign`)

Every route, interactive control, API binding, UI state, and test coverage status before UI v2 redesign. **Zero function loss** requires every row below to remain preserved after redesign.

## Summary Counts
- **Public & Customer Screens**: 4 (`HomePage`, `AboutPage`, `CustomerStatusPage`, `LoungeBoardPage`)
- **Shared Auth & Design Screens**: 3 (`LoginPage`, `ForgotPasswordPage`, `DesignSystemPage`)
- **Staff Mobile-First Screens**: 6 (`StaffDashboardPage`, `StaffRegisterPage`, `StaffQueuePage`, `StaffQcPage`, `StaffAttendancePage`, `StaffProfilePage`)
- **Owner & Manager Screens**: 16 (`OwnerDashboardPage`, `OwnerOrdersBoardPage`, `OwnerCustomersPage`, `OwnerPackagesPage`, `OwnerFinancePage`, `OwnerWhatsappPage`, `OwnerRemindersPage`, `OwnerGrowthPage`, `OwnerPeoplePage`, `OwnerInventoryPage`, `OwnerReportsPage`, `OwnerAssistantPage`, `OwnerEmployeesPage`, `OwnerAttendancePage`, `OwnerAuditPage`, `OwnerSettingsPage`)
- **Global Shell & Shared Components**: `AppShell`, `CommandPalette` (`Ctrl/Cmd+K`), `LaunchWashLoader`, `ReadyForPickupButton`, `ToastViewport`

## Feature Matrix

| Route / Component | Role Access | API Endpoints | UI States | Test Coverage | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/` (`HomePage`) | Public | `GET /api/public/studio` | Loading, Loaded | API test (`public/studio`) | Preserved |
| `/about` (`AboutPage`) | Public | `GET /api/public/studio` | Loaded | API test | Preserved |
| `/status/:token` (`CustomerStatusPage`) | Customer (Token) | `GET /api/public/status/:token`, `POST .../feedback` | Loading, Error, Loaded | API test (`whatsapp-and-finance`) | Preserved |
| `/lounge` (`LoungeBoardPage`) | Auth (All) | `GET /api/orders` (10s poll) | Loaded, Empty | API test (`orders`) | Preserved |
| `/login` (`LoginPage`) | Public | `POST /api/auth/login`, `POST /api/auth/change-password` | Idle, Loading, Error, 2FA, Force-PW | API test (`rbac-and-auth`) | Preserved |
| `/forgot-password` (`ForgotPasswordPage`) | Public | `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` | Request, Confirm, Error | API unit/route | Preserved |
| `/design` (`DesignSystemPage`) | Public | None | Interactive showcase | Web test (`design-system.test.tsx`) | Preserved |
| `/staff` (`StaffDashboardPage`) | Staff, Manager, Owner | `GET /api/orders?mine=true`, `useRealtimeSync` | Online/Offline, Outbox count, Empty | API + UI selectors | Preserved |
| `/staff/register` (`StaffRegisterPage`) | Staff, Manager, Owner | `GET /api/packages`, `GET /api/vehicles/lookup`, `POST /api/orders`, IndexedDB outbox | Welcome back badge, Offline queue, Error | API test (`operations-workflow`) | Preserved |
| `/staff/queue` (`StaffQueuePage`) | Staff, Manager, Owner | `GET /api/orders`, `PUT /api/orders/:id/status`, `POST /api/orders/:id/deliver`, `ReadyForPickupButton` | Loading, Empty, Error, Offline queue | API test (`operations-workflow`) | Preserved |
| `/staff/qc` (`StaffQcPage`) | Staff, Manager, Owner | `GET /api/orders?status=quality_check`, `GET /api/orders/qc-checklist`, `POST /api/orders/:id/quality-check` | Empty, Pass, Fail-rework | API test (`operations-workflow`) | Preserved |
| `/staff/attendance` (`StaffAttendancePage`) | Staff, Manager, Owner | `GET /api/attendance/me`, `POST /api/attendance/check-in`, `POST /api/attendance/check-out`, `POST /api/attendance/leaves` | On-shift, Checked-out, Leave form | API test (`operations-workflow`) | Preserved |
| `/staff/profile` (`StaffProfilePage`) | Staff, Manager, Owner | `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id` | Outdoor toggle, Left-hand toggle, Sessions | API test (`rbac-and-auth`) | Preserved |
| `/owner` (`OwnerDashboardPage`) | Owner, Manager | `GET /api/orders/overview`, `useRealtimeSync` | Loading, Live counts, Activity feed | API test (`operations-workflow`) | Preserved |
| `/owner/orders` (`OwnerOrdersBoardPage`) | Owner, Manager | `GET /api/orders`, `GET /api/orders/recommend-assignee`, `POST /api/orders/:id/assign` | Kanban, Bay, List, Assign modal | API test (`operations-workflow`) | Preserved |
| `/owner/customers` (`OwnerCustomersPage`) | Owner, Manager | `GET /api/customers` | Loading, Search, Cards | API test (`retention-and-people`) | Preserved |
| `/owner/packages` (`OwnerPackagesPage`) | Owner, Manager | `GET /api/packages`, `POST /api/packages` | List, Create modal | API test (`operations-workflow`) | Preserved |
| `/owner/finance` (`OwnerFinancePage`) | Owner | `GET /api/financial/summary`, `GET /api/invoices`, `POST /api/invoices/order/:id`, `POST /api/payments`, `GET/POST /api/expenses` | Derived P&L, Payment/Expense modals | API test (`whatsapp-and-finance`) | Preserved |
| `/owner/whatsapp` (`OwnerWhatsappPage`) | Owner, Manager | `GET /api/whatsapp/status`, `GET /api/whatsapp/logs`, `GET/PUT /api/whatsapp/templates`, `POST /api/whatsapp/simulate-webhook` | Mock banner, Logs, Simulator, Template modal | API test (`whatsapp-and-finance`) | Preserved |
| `/owner/reminders` (`OwnerRemindersPage`) | Owner, Manager | `GET /api/reminders`, `POST /api/reminders/run-due` | Funnel, Rules, Jobs | API test (`retention-and-people`) | Preserved |
| `/owner/growth` (`OwnerGrowthPage`) | Owner, Manager | `GET /api/growth/segments`, `GET/POST /api/growth/coupons`, `GET /api/growth/loyalty` | Segments, Coupons modal, Leaderboard | API test (`retention-and-people`) | Preserved |
| `/owner/people` (`OwnerPeoplePage`) | Owner | `GET /api/people/performance`, `GET/POST /api/people/salaries/transactions` | Perf table, Payouts, Salary modal | API test (`retention-and-people`) | Preserved |
| `/owner/inventory` (`OwnerInventoryPage`) | Owner, Manager | `GET/POST /api/inventory`, `POST /api/inventory/:id/adjust` | Low-stock alerts, Adjust buttons, Modal | API test (`retention-and-people`) | Preserved |
| `/owner/reports` (`OwnerReportsPage`) | Owner | `GET /api/reports/analytics`, `GET /api/reports/daily` | Daily summary, Recharts bar, CSV export | API test (`intelligence-and-security`) | Preserved |
| `/owner/assistant` (`OwnerAssistantPage`) | Owner | `POST /api/ai/query` | Suggestions, Chat history, Tool citation | API test (`intelligence-and-security`) | Preserved |
| `/owner/employees` (`OwnerEmployeesPage`) | Owner, Manager | `GET/POST /api/employees`, `PUT /api/employees/:id` | Loading, Empty, Error, Create modal | API test (`rbac-and-auth`) | Preserved |
| `/owner/attendance` (`OwnerAttendancePage`) | Owner, Manager | `GET /api/attendance`, `PUT /api/attendance/leaves/:id` | Check-ins, Leave approve/reject | API test (`operations-workflow`) | Preserved |
| `/owner/audit` (`OwnerAuditPage`) | Owner | `GET /api/audit` | Loading, Empty, Error, Immutable table | API test (`rbac-and-auth`) | Preserved |
| `/owner/settings` (`OwnerSettingsPage`) | Owner, Manager | `GET/PUT /api/settings`, `POST /api/auth/2fa/setup`, `POST /api/auth/2fa/enable` | Loading, Form, 2FA setup | API test (`rbac-and-auth`) | Preserved |
