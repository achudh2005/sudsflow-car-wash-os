import { describe, expect, it } from 'vitest';
import {
  buildUpiUri,
  computeAccountingSummary,
  computeGstSplitPaise,
  getIndianFinancialYear,
} from '../utils/accounting.js';

describe('Accounting & GST calculations (integer paise)', () => {
  it('computes Gross/Net Revenue, Gross/Net Profit, Unpaid Receivables & Advances accurately', () => {
    const summary = computeAccountingSummary({
      invoices: [
        {
          subtotalPaise: 100000, // ₹1,000
          discountPaise: 10000, // ₹100
          cgstPaise: 8100,
          sgstPaise: 8100,
          totalPaise: 106200,
          paidPaise: 50000, // partial ₹500
          status: 'partial',
        },
        {
          subtotalPaise: 50000, // ₹500 unpaid
          discountPaise: 0,
          cgstPaise: 0,
          sgstPaise: 0,
          totalPaise: 50000,
          paidPaise: 0,
          status: 'unpaid',
        },
      ],
      payments: [
        { amountPaise: 50000, paymentType: 'partial', status: 'completed' },
        { amountPaise: 20000, paymentType: 'advance', status: 'completed' },
      ],
      refunds: [{ amountPaise: 5000 }],
      expenses: [
        { amountPaise: 15000, isDirectCost: true },
        { amountPaise: 25000, isDirectCost: false },
      ],
    });

    expect(summary.grossRevenuePaise).toBe(150000);
    expect(summary.netRevenuePaise).toBe(135000); // 150000 - 10000 - 5000
    expect(summary.paidCashPaise).toBe(45000); // 50000 - 5000 refund (excludes 20000 advance)
    expect(summary.unpaidReceivablesPaise).toBe(106200); // 56200 + 50000
    expect(summary.advanceLiabilityPaise).toBe(20000);
    expect(summary.grossProfitPaise).toBe(120000); // 135000 - 15000
    expect(summary.netOperatingProfitPaise).toBe(95000); // 120000 - 25000
  });

  it('splits 18% GST into equal integer CGST + SGST and formats Indian FY & UPI URI', () => {
    const gst = computeGstSplitPaise(59900, 18);
    expect(gst.totalTaxPaise).toBe(10782);
    expect(gst.cgstPaise).toBe(5391);
    expect(gst.sgstPaise).toBe(5391);

    expect(getIndianFinancialYear(new Date('2026-05-15T10:00:00Z'))).toBe('FY26-27');
    expect(getIndianFinancialYear(new Date('2026-02-15T10:00:00Z'))).toBe('FY25-26');

    const upi = buildUpiUri({
      upiId: 'abccarwash@okicici',
      payeeName: 'ABC Car Wash',
      amountPaise: 59900,
      transactionNote: 'INV-001',
    });
    expect(upi).toContain('pa=abccarwash%40okicici');
    expect(upi).toContain('am=599.00');
  });
});
