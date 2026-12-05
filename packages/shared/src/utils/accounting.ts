/**
 * Pure integer-paise financial & accounting helpers for SudsFlow.
 */

export interface AccountingSummaryInput {
  invoices: Array<{
    subtotalPaise: number;
    discountPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    totalPaise: number;
    paidPaise: number;
    status: string;
  }>;
  payments: Array<{
    amountPaise: number;
    paymentType: string;
    status: string;
  }>;
  refunds: Array<{
    amountPaise: number;
  }>;
  expenses: Array<{
    amountPaise: number;
    isDirectCost: boolean;
  }>;
}

export interface AccountingSummary {
  grossRevenuePaise: number;
  discountsPaise: number;
  refundsPaise: number;
  netRevenuePaise: number;
  gstCollectedPaise: number;
  paidCashPaise: number;
  unpaidReceivablesPaise: number;
  advanceLiabilityPaise: number;
  directCostsPaise: number;
  operatingExpensesPaise: number;
  grossProfitPaise: number;
  netOperatingProfitPaise: number;
}

export function computeAccountingSummary(input: AccountingSummaryInput): AccountingSummary {
  let grossRevenuePaise = 0;
  let discountsPaise = 0;
  let gstCollectedPaise = 0;
  let unpaidReceivablesPaise = 0;

  for (const inv of input.invoices) {
    if (inv.status === 'void') continue;
    grossRevenuePaise += inv.subtotalPaise;
    discountsPaise += inv.discountPaise;
    gstCollectedPaise += inv.cgstPaise + inv.sgstPaise;
    const due = Math.max(0, inv.totalPaise - inv.paidPaise);
    unpaidReceivablesPaise += due;
  }

  let refundsPaise = 0;
  for (const ref of input.refunds) {
    refundsPaise += ref.amountPaise;
  }

  let paidCashPaise = 0;
  let advanceLiabilityPaise = 0;
  for (const pay of input.payments) {
    if (pay.status !== 'completed') continue;
    if (pay.paymentType === 'advance') {
      advanceLiabilityPaise += pay.amountPaise;
    } else {
      paidCashPaise += pay.amountPaise;
    }
  }
  paidCashPaise = Math.max(0, paidCashPaise - refundsPaise);

  let directCostsPaise = 0;
  let operatingExpensesPaise = 0;
  for (const exp of input.expenses) {
    if (exp.isDirectCost) {
      directCostsPaise += exp.amountPaise;
    } else {
      operatingExpensesPaise += exp.amountPaise;
    }
  }

  const netRevenuePaise = grossRevenuePaise - discountsPaise - refundsPaise;
  const grossProfitPaise = netRevenuePaise - directCostsPaise;
  const netOperatingProfitPaise = grossProfitPaise - operatingExpensesPaise;

  return {
    grossRevenuePaise,
    discountsPaise,
    refundsPaise,
    netRevenuePaise,
    gstCollectedPaise,
    paidCashPaise,
    unpaidReceivablesPaise,
    advanceLiabilityPaise,
    directCostsPaise,
    operatingExpensesPaise,
    grossProfitPaise,
    netOperatingProfitPaise,
  };
}

/**
 * Computes 18% GST split into 9% CGST + 9% SGST on taxable integer paise.
 */
export function computeGstSplitPaise(taxablePaise: number, gstRatePercent = 18): {
  cgstPaise: number;
  sgstPaise: number;
  totalTaxPaise: number;
} {
  if (gstRatePercent <= 0 || taxablePaise <= 0) {
    return { cgstPaise: 0, sgstPaise: 0, totalTaxPaise: 0 };
  }
  const totalTaxPaise = Math.round((taxablePaise * gstRatePercent) / 100);
  const cgstPaise = Math.floor(totalTaxPaise / 2);
  const sgstPaise = totalTaxPaise - cgstPaise;
  return { cgstPaise, sgstPaise, totalTaxPaise };
}

/**
 * Returns Indian Financial Year label e.g. "FY26-27" (April to March) in Asia/Kolkata.
 */
export function getIndianFinancialYear(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getMonth() + 1);
  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  return `FY${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`;
}

/**
 * Builds an NPCI UPI deep-link URI with exact INR amount.
 */
export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amountPaise: number;
  transactionNote: string;
}): string {
  const rupees = (params.amountPaise / 100).toFixed(2);
  const qs = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    am: rupees,
    cu: 'INR',
    tn: params.transactionNote,
  });
  return `upi://pay?${qs.toString()}`;
}
