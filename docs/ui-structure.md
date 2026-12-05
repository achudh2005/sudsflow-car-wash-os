# SudsFlow UI Page Structure

## 1. Public & Customer-Facing Routes
- `/` — **Public Landing Page**: Scroll-driven wash tunnel hero, animated WhatsApp phone mockup, Features Bento Grid, 4-step How It Works, live DB-backed Packages & Pricing, Before/After drag slider, live Cars Washed counter, FAQ, Opening Hours ("Open Now" badge), Location & WhatsApp CTA.
- `/about` — **About Page**: Developer story (Achudh Shaji — Pala, Kottayam, Kerala; MCA Amal Jyothi; BCA Amrita) + Owner-editable "About the Car Wash" studio story, team & values.
- `/status/:token` — **Customer Live Status Page** *(Phase 3)*: No-login tokenized bilingual (EN/ML) live tracker, animated car bay status, countdown, UPI QR payment, before/after photos, loyalty & rebook.
- `/book` — **Public Appointment Booking** *(Phase 4)*: Capacity-aware slot booking.

## 2. Authentication & Design System Routes
- `/login` — Unified Owner/Staff login with role-aware redirect, TOTP 2FA prompt, and forced first-login password change flow.
- `/forgot-password` — WhatsApp / Email OTP password reset.
- `/design` — **Car Wash Design System Showcase**: All theme modes (Light, Dark, Outdoor), custom SVG illustrations & vehicle silhouettes, launch/inline/skeleton loaders, buttons, inputs (plate, phone, OTP, date), tables, badges, modals/bottom sheets.

## 3. Owner & Manager Portal (`/owner/*`)
- `/owner` — Live Overview Dashboard (stats, WebSocket shop activity, charts)
- `/owner/activity` — Live Shop Activity Feed
- `/owner/orders` & `/owner/orders/:id` — Service Orders, Live Bay/Kanban/List Board, Job Card & QC
- `/owner/vehicles` — Vehicle Registry & History
- `/owner/customers` — Customer CRM, Segments & Merge
- `/owner/bookings` — Appointments & Capacity
- `/owner/employees` — Staff Directory, Accounts, Permissions & Shifts
- `/owner/attendance` — Attendance, Leaves & Corrections
- `/owner/performance` — Employee Performance & Task Contributions
- `/owner/packages` — Packages, Add-ons & Per-Category Pricing
- `/owner/payments` — Payments, UPI QR, Cash Drawer & Refunds
- `/owner/invoices` — Digital GST Invoices (A4/Thermal/WhatsApp)
- `/owner/expenses` — Expenses & Recurring Costs
- `/owner/finance` — P&L, Accounting & Salaries
- `/owner/inventory` — Stock, Suppliers & Low-Stock Alerts
- `/owner/loyalty` — Loyalty Tiers, Memberships & Referrals
- `/owner/campaigns` — Offers, Coupons & WhatsApp Campaigns
- `/owner/whatsapp` — WhatsApp Templates, Logs, Simulator & Inbox
- `/owner/feedback` — Ratings & Complaint Resolution
- `/owner/reports` — Analytics & PDF/Excel Exports
- `/owner/assistant` — AI Business Assistant
- `/owner/notifications` — Notification Centre & Preferences
- `/owner/audit` — Append-Only Audit Log Viewer
- `/owner/settings` — Business Profile, Branding, Hours, About Content, Security & 2FA

## 4. Staff Mobile-First Portal (`/staff/*`)
*(Bottom navigation with overflow menu, 64px+ primary tap targets, Outdoor high-contrast mode, Offline Outbox indicator)*
- `/staff` — My Dashboard (assigned jobs, attendance status, quick check-in)
- `/staff/register` — Quick Vehicle Check-In (plate formatter, duplicate check, damage tap-map, key tag)
- `/staff/queue` — Vehicle Queue & Bay Board
- `/staff/jobs` — My Assigned Jobs & Task Updates
- `/staff/qc` — Quality Inspection Checklist
- `/staff/completed` — Completed Jobs & Delivery Verification
- `/staff/customers` — Customer Search
- `/staff/attendance` — Check-In / Check-Out & My Attendance History
- `/staff/history` — My Work History
- `/staff/notifications` — Staff Notifications
- `/staff/profile` — Profile, Sessions & Theme/Outdoor/Left-Hand Preferences
