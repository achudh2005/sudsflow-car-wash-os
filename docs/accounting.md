# SudsFlow Accounting & Finance Rules

All monetary values in SudsFlow are stored and computed strictly as **integer paise** (`1 INR = 100 paise`). Floating-point arithmetic is forbidden for financial calculations.

## 1. Core Revenue & Profit Equations

- **Gross Revenue** = Sum of `subtotal_paise` across issued invoices (before discounts and tax).
- **Net Revenue** = `Gross Revenue - Discounts - Refunds`.
- **Gross Profit** = `Net Revenue - Direct Service Costs` (e.g., chemicals, consumables, direct wash supplies).
- **Net Operating Profit** = `Net Revenue - Direct Service Costs - Operating Expenses` (e.g., rent, electricity, water, salaries, marketing).

## 2. Cash vs Accrual & Liabilities

- **Paid Revenue (Cash Collected)** = Sum of completed `payments` (excluding `advance` not yet applied or `refunded` amounts).
- **Unpaid Invoices (Accounts Receivable)** = Sum of `(invoice.total_paise - invoice.paid_paise)` where `invoice.status IN ('unpaid', 'partial')`. Unpaid invoices are **never** counted as cash received.
- **Advance Payments (Liability)** = Payments recorded with `payment_type = 'advance'` before the service order is invoiced/delivered.

## 3. Immutability & Invoice Numbering

- **Profit is never stored as an editable field.** It is always derived from underlying transactions.
- **Gap-free Indian Financial Year Invoice Numbering**: April 1 to March 31 (`FY26-27/0001`).
- **GST Split**: When GST applies (18% standard service rate), tax is split equally into **9% CGST + 9% SGST** in integer paise.
- Corrections occur via **refunds** or credit adjustments — historical invoices and payments are never overwritten.
