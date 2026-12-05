# SudsFlow Database ER Diagram

All tables include `created_at` and `updated_at` timestamps (except append-only logs which are immutable), UUID primary keys, explicit foreign keys, and `branch_id` where branch-scoped.

```mermaid
erDiagram
    branches ||--o{ employees : has
    branches ||--o{ service_orders : hosts
    branches ||--o{ inventory_items : stocks
    branches ||--o{ business_settings : configures

    users ||--o| employees : links
    users ||--o{ user_sessions : owns
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : defined_in
    roles ||--o{ users : assigned_to

    employees ||--o{ attendance : logs
    employees ||--o{ leave_requests : submits
    employees ||--o{ job_assignments : works_on
    employees ||--o{ salaries : receives

    customers ||--o{ vehicles : owns
    customers ||--o{ customer_consents : records
    customers ||--o{ service_orders : places
    customers ||--o| loyalty_accounts : earns
    customers ||--o{ bookings : schedules

    vehicles ||--o{ service_orders : undergoes
    service_packages ||--o{ package_prices_by_category : priced_for
    service_packages ||--o{ service_orders : selected_in
    service_packages ||--o{ package_consumables : consumes

    service_orders ||--o{ job_assignments : delegates
    service_orders ||--o{ job_tasks : tracks
    service_orders ||--o{ job_status_history : audits
    service_orders ||--o{ vehicle_photos : captures
    service_orders ||--o{ quality_inspections : verifies
    service_orders ||--o| invoices : bills
    service_orders ||--o{ payments : settles
    service_orders ||--o{ whatsapp_logs : notifies
    service_orders ||--o{ reminder_jobs : triggers
    service_orders ||--o| feedback : collects

    invoices ||--o{ invoice_items : details
    payments ||--o{ refunds : reverses
    expense_categories ||--o{ expenses : classifies
    inventory_items ||--o{ inventory_transactions : moves
    suppliers ||--o{ inventory_transactions : supplies
```

## Core Table Groups (54 Tables)

1. **Identity & RBAC**: `branches`, `users`, `user_sessions`, `roles`, `permissions`, `role_permissions`, `audit_logs`, `business_settings`
2. **Workforce**: `employees`, `attendance`, `leave_requests`, `salaries`, `salary_transactions`
3. **CRM & Vehicles**: `customers`, `customer_consents`, `vehicles`, `bookings`
4. **Catalog & Operations**: `service_packages`, `service_addons`, `package_prices_by_category`, `service_orders`, `job_assignments`, `job_tasks`, `job_status_history`, `vehicle_photos`, `quality_inspections`, `quality_checklist_items`, `outbox_events`
5. **Finance & Accounting**: `invoices`, `invoice_items`, `payments`, `refunds`, `expense_categories`, `expenses`, `cash_drawer_sessions`
6. **Inventory**: `suppliers`, `inventory_items`, `inventory_transactions`, `package_consumables`
7. **Retention & Loyalty**: `memberships`, `loyalty_accounts`, `loyalty_transactions`, `offers`, `coupons`, `coupon_redemptions`, `referrals`, `campaigns`, `campaign_recipients`
8. **Messaging, Reminders & Feedback**: `message_templates`, `whatsapp_logs`, `reminder_rules`, `reminder_jobs`, `feedback`, `complaints`, `notifications`, `notification_preferences`
