import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  formatDateIST,
  formatINRFromPaise,
  rupeesToPaise,
  type AccountingSummary,
  type FeatureFlags,
} from '@sudsflow/shared';
import { apiRequest } from '../../lib/api';
import { shareOrDownloadTextFile } from '../../lib/native';
import { useToastStore } from '../../stores/useToastStore';
import { Badge, Button, Card, Input, Modal } from '../../components/carwash/ui';
import { InvoicePrintModal, type InvoiceDetailPayload } from '../../components/carwash/InvoicePrintModal';

interface InvoiceRow {
  invoice: {
    id: string;
    orderId: string;
    invoiceNumber: string;
    totalPaise: number;
    paidPaise: number;
    status: string;
    issuedAt: string;
  };
  customerName: string;
  plateFormatted: string;
  orderNumber: string;
}

interface ExpenseRow {
  expense: {
    id: string;
    amountPaise: number;
    description: string;
    expenseDate: string;
    paymentMethod: string;
    vendor: string | null;
  };
  categoryName: string;
  isDirectCost: boolean;
}

interface OrderToBill {
  id: string;
  orderNumber: string;
  plateFormatted: string;
  totalPaise: number;
}

interface PaymentRow {
  id: string;
  orderId: string;
  invoiceId: string | null;
  amountPaise: number;
  method: string;
  status: string;
  paidAt: string;
}

interface PaymentLinkData {
  links: Array<{
    id: string;
    providerLinkId: string;
    shortUrl: string;
    amountPaise: number;
    feePaise: number;
    status: string;
    provider: string;
    createdAt: string;
  }>;
  summary: {
    totalCreated: number;
    paidCount: number;
    expiredCount: number;
    failedCount: number;
    totalCollectedPaise: number;
    totalFeesPaise: number;
  };
}

export function OwnerFinancePage() {
  const qc = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [catName, setCatName] = useState('Chemicals & Consumables');
  const [isDirect, setIsDirect] = useState(true);
  const [expRupees, setExpRupees] = useState('');
  const [expDesc, setExpDesc] = useState('');

  const [payModal, setPayModal] = useState<InvoiceRow | null>(null);
  const [payRupees, setPayRupees] = useState('');
  const [payMethod, setPayMethod] = useState<'upi' | 'cash' | 'card'>('upi');
  const [printInvoice, setPrintInvoice] = useState<InvoiceDetailPayload | null>(null);
  const [refundModal, setRefundModal] = useState<PaymentRow | null>(null);
  const [refundRupees, setRefundRupees] = useState('');
  const [refundReason, setRefundReason] = useState('Customer requested adjustment');
  const [utilType, setUtilType] = useState<'water_meter' | 'water_tanker' | 'electricity_meter'>('water_meter');
  const [utilValue, setUtilValue] = useState('');
  const [utilCostRupees, setUtilCostRupees] = useState('');

  const { data: featureFlags } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => apiRequest<FeatureFlags>('/api/settings/features'),
  });
  const utilitiesEnabled = (featureFlags ?? DEFAULT_FEATURE_FLAGS).utilityTracker;

  const { data: utilAnalytics } = useQuery({
    queryKey: ['utilities-analytics'],
    queryFn: () =>
      apiRequest<{
        summary: {
          avgWaterLitresPerWash: number | null;
          avgPowerUnitsPerWash: number | null;
          avgUtilityCostPerWashPaise: number | null;
          leakAlerts: Array<{ date: string; anomalyReason: string | null }>;
        };
      }>('/api/utilities/analytics'),
    enabled: utilitiesEnabled,
  });

  const recordUtilityMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/utilities/readings', {
        method: 'POST',
        body: JSON.stringify({
          readingDate: new Date().toISOString().slice(0, 10),
          readingType: utilType,
          ...(utilType === 'water_tanker'
            ? { tankerLitres: Number(utilValue) || 0 }
            : { meterValue: Number(utilValue) || 0 }),
          totalCostPaise: rupeesToPaise(utilCostRupees || '0'),
        }),
      }),
    onSuccess: () => {
      setUtilValue('');
      setUtilCostRupees('');
      void qc.invalidateQueries({ queryKey: ['utilities-analytics'] });
      pushToast({ title: 'Utility reading recorded', variant: 'success' });
    },
  });

  const { data: summary } = useQuery({
    queryKey: ['financial-summary'],
    queryFn: () => apiRequest<AccountingSummary>('/api/financial/summary'),
  });

  const { data: invoices } = useQuery({
    queryKey: ['invoices'],
    queryFn: () => apiRequest<InvoiceRow[]>('/api/invoices'),
  });

  const { data: expenses } = useQuery({
    queryKey: ['expenses'],
    queryFn: () => apiRequest<ExpenseRow[]>('/api/expenses'),
  });

  const { data: orders } = useQuery({
    queryKey: ['orders', 'for-billing'],
    queryFn: () => apiRequest<OrderToBill[]>('/api/orders'),
  });

  const { data: payments } = useQuery({
    queryKey: ['payments'],
    queryFn: () => apiRequest<PaymentRow[]>('/api/payments'),
  });

  const { data: paymentLinksData } = useQuery({
    queryKey: ['payment-links'],
    queryFn: () => apiRequest<PaymentLinkData>('/api/payment-links'),
  });

  const sendLinkMutation = useMutation({
    mutationFn: (invoiceId: string) =>
      apiRequest(`/api/payment-links/invoice/${invoiceId}`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payment-links'] });
      pushToast({ title: 'UPI Payment Link created & sent via WhatsApp' });
    },
    onError: (err: Error) => {
      pushToast({ title: 'Could not create link', description: err.message });
    },
  });

  const simulatePaidLinkMutation = useMutation({
    mutationFn: (providerLinkId: string) =>
      apiRequest(`/api/payment-links/${providerLinkId}/simulate-paid`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payment-links'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['financial-summary'] });
      pushToast({ title: 'Webhook reconciled: Invoice marked paid' });
    },
  });

  const genInvoiceMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiRequest(`/api/invoices/order/${orderId}`, {
        method: 'POST',
        body: JSON.stringify({ applyGst: true, discountPaise: 0 }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['financial-summary'] });
      pushToast({ title: 'GST Invoice generated' });
    },
  });

  const payMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          orderId: payModal!.invoice.orderId,
          invoiceId: payModal!.invoice.id,
          amountPaise: rupeesToPaise(payRupees),
          method: payMethod,
          paymentType: 'full',
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['financial-summary'] });
      pushToast({ title: 'Payment recorded!' });
      setPayModal(null);
    },
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/payments/${refundModal!.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amountPaise: rupeesToPaise(refundRupees),
          reason: refundReason.trim() || 'Owner refund',
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['payments'] });
      qc.invalidateQueries({ queryKey: ['financial-summary'] });
      pushToast({ title: 'Refund processed & ledger updated' });
      setRefundModal(null);
    },
    onError: (err: Error) => {
      pushToast({ title: 'Refund failed', description: err.message });
    },
  });

  const handleExportInvoicesCsv = async () => {
    const rows = [
      ['InvoiceNumber', 'OrderNumber', 'Customer', 'Plate', 'Status', 'TotalINR', 'PaidINR', 'IssuedAt'].join(','),
      ...(invoices ?? []).map((r) =>
        [
          r.invoice.invoiceNumber,
          r.orderNumber,
          `"${r.customerName.replace(/"/g, '""')}"`,
          r.plateFormatted,
          r.invoice.status,
          (r.invoice.totalPaise / 100).toFixed(2),
          (r.invoice.paidPaise / 100).toFixed(2),
          r.invoice.issuedAt,
        ].join(','),
      ),
    ].join('\n');
    await shareOrDownloadTextFile({
      filename: `sudsflow-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      content: rows,
      mimeType: 'text/csv',
      title: 'SudsFlow GST Invoices CSV',
    });
    pushToast({ title: 'Invoices CSV exported' });
  };

  const expenseMutation = useMutation({
    mutationFn: (e: FormEvent) => {
      e.preventDefault();
      return apiRequest('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          categoryName: catName,
          isDirectCost: isDirect,
          amountPaise: rupeesToPaise(expRupees),
          description: expDesc,
          expenseDate: new Date().toISOString().slice(0, 10),
          paymentMethod: 'upi',
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['financial-summary'] });
      pushToast({ title: 'Expense recorded' });
      setExpenseOpen(false);
      setExpRupees('');
      setExpDesc('');
    },
  });

  const invoicedOrderIds = new Set((invoices ?? []).map((i) => i.invoice.orderId));
  const unbilledOrders = (orders ?? []).filter((o) => !invoicedOrderIds.has(o.id)).slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Badge variant="gold">Derived Ledger · Integer Paise</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight mt-1.5">
            Finance, Invoices & P&amp;L
          </h1>
          <p className="text-sm text-[var(--sf-text-muted)]">
            Real-time accounting derived strictly from invoices, payments, refunds, and expenses.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void handleExportInvoicesCsv()}>
            Export Invoices CSV
          </Button>
          <Button onClick={() => setExpenseOpen(true)}>+ Record Expense</Button>
        </div>
      </div>

      {/* Derived Accounting Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Net Revenue</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1">
            {formatINRFromPaise(summary?.netRevenuePaise ?? 0)}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Paid Cash Collected</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-[var(--sf-mint)]">
            {formatINRFromPaise(summary?.paidCashPaise ?? 0)}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Unpaid Receivables</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-[var(--sf-gold)]">
            {formatINRFromPaise(summary?.unpaidReceivablesPaise ?? 0)}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--sf-text-muted)]">Net Operating Profit</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1 text-[var(--sf-accent)]">
            {formatINRFromPaise(summary?.netOperatingProfitPaise ?? 0)}
          </p>
        </Card>
      </div>

      {/* Quick Generate Invoice */}
      {unbilledOrders.length > 0 && (
        <Card className="space-y-3">
          <h2 className="font-bold text-sm">Ready to Invoice</h2>
          <div className="flex flex-wrap gap-2">
            {unbilledOrders.map((o) => (
              <Button
                key={o.id}
                size="sm"
                variant="secondary"
                onClick={() => genInvoiceMutation.mutate(o.id)}
              >
                Invoice {o.plateFormatted} ({o.orderNumber})
              </Button>
            ))}
          </div>
        </Card>
      )}

      {/* Invoices List */}
      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Digital GST Invoices</h2>
        {!invoices?.length ? (
          <p className="text-xs text-[var(--sf-text-muted)]">No invoices generated yet.</p>
        ) : (
          <div className="divide-y divide-[var(--sf-border)]">
            {invoices.map((row) => {
              const due = Math.max(0, row.invoice.totalPaise - row.invoice.paidPaise);
              return (
                <div
                  key={row.invoice.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm">
                        {row.invoice.invoiceNumber}
                      </span>
                      <Badge
                        variant={
                          row.invoice.status === 'paid'
                            ? 'mint'
                            : row.invoice.status === 'partial'
                              ? 'gold'
                              : 'coral'
                        }
                      >
                        {row.invoice.status.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      {row.plateFormatted} · {row.customerName} · {formatDateIST(row.invoice.issuedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums text-sm">
                      {formatINRFromPaise(row.invoice.totalPaise)}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        void apiRequest<InvoiceDetailPayload>(`/api/invoices/${row.invoice.id}`)
                          .then((detail) => setPrintInvoice(detail))
                          .catch((err: Error) =>
                            pushToast({ title: 'Could not load invoice', description: err.message }),
                          );
                      }}
                    >
                      View / Print
                    </Button>
                    {due > 0 && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={sendLinkMutation.isPending}
                          onClick={() => sendLinkMutation.mutate(row.invoice.id)}
                        >
                          Send Payment Link
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            setPayModal(row);
                            setPayRupees(String(due / 100));
                          }}
                        >
                          Record Payment
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Recent Payments & Refunds */}
      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Recent Payments &amp; Refunds</h2>
        {!payments?.length ? (
          <p className="text-xs text-[var(--sf-text-muted)]">No payments recorded yet.</p>
        ) : (
          <div className="divide-y divide-[var(--sf-border)]">
            {payments.slice(0, 8).map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold uppercase">{p.method}</span> ·{' '}
                  <span className="text-[var(--sf-text-muted)]">{formatDateIST(p.paidAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold tabular-nums">{formatINRFromPaise(p.amountPaise)}</span>
                  {p.status !== 'refunded' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setRefundModal(p);
                        setRefundRupees(String(p.amountPaise / 100));
                      }}
                    >
                      Refund
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Payment Links Reconciliation */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-bold text-sm">UPI Payment Links &amp; Reconciliation</h2>
          <div className="flex gap-2">
            <Badge variant="mint">{paymentLinksData?.summary?.paidCount ?? 0} Paid</Badge>
            <Badge variant="aqua">
              Collected: {formatINRFromPaise(paymentLinksData?.summary?.totalCollectedPaise ?? 0)}
            </Badge>
          </div>
        </div>
        {!paymentLinksData?.links?.length ? (
          <p className="text-xs text-[var(--sf-text-muted)]">No UPI payment links generated yet.</p>
        ) : (
          <div className="divide-y divide-[var(--sf-border)]">
            {paymentLinksData.links.slice(0, 8).map((l) => (
              <div key={l.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-semibold">{l.providerLinkId}</span> ·{' '}
                  <Badge variant={l.status === 'paid' ? 'mint' : 'gold'}>{l.status.toUpperCase()}</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold tabular-nums">{formatINRFromPaise(l.amountPaise)}</span>
                  {l.status === 'created' && l.provider === 'mock' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => simulatePaidLinkMutation.mutate(l.providerLinkId)}
                    >
                      Simulate Paid
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Expenses List */}
      <Card className="space-y-3">
        <h2 className="font-bold text-sm">Recent Expenses</h2>
        <div className="divide-y divide-[var(--sf-border)]">
          {(expenses ?? []).slice(0, 10).map((e) => (
            <div key={e.expense.id} className="py-2.5 flex items-center justify-between text-xs">
              <div>
                <span className="font-semibold">{e.categoryName}</span> · {e.expense.description}
              </div>
              <span className="font-bold tabular-nums text-[var(--sf-coral)]">
                −{formatINRFromPaise(e.expense.amountPaise)}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <InvoicePrintModal
        open={Boolean(printInvoice)}
        onClose={() => setPrintInvoice(null)}
        detail={printInvoice}
      />

      {/* Refund Modal */}
      <Modal
        open={Boolean(refundModal)}
        onClose={() => setRefundModal(null)}
        title="Issue Payment Refund"
      >
        <div className="space-y-4">
          <Input
            label="Refund Amount (₹)"
            type="number"
            value={refundRupees}
            onChange={(e) => setRefundRupees(e.target.value)}
          />
          <Input
            label="Reason"
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
            required
          />
          <Button
            variant="danger"
            onClick={() => refundMutation.mutate()}
            loading={refundMutation.isPending}
            className="w-full"
          >
            Confirm Refund
          </Button>
        </div>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={`Record Payment · ${payModal?.invoice.invoiceNumber ?? ''}`}
      >
        <div className="space-y-4">
          <Input
            label="Amount (₹)"
            type="number"
            value={payRupees}
            onChange={(e) => setPayRupees(e.target.value)}
          />
          <div className="flex gap-2">
            {(['upi', 'cash', 'card'] as const).map((m) => (
              <Button
                key={m}
                size="sm"
                variant={payMethod === m ? 'primary' : 'secondary'}
                onClick={() => setPayMethod(m)}
                className="flex-1 uppercase"
              >
                {m}
              </Button>
            ))}
          </div>
          <Button onClick={() => payMutation.mutate()} loading={payMutation.isPending} className="w-full">
            Save Payment
          </Button>
        </div>
      </Modal>

      {/* Record Expense Modal */}
      <Modal open={expenseOpen} onClose={() => setExpenseOpen(false)} title="Record Business Expense">
        <form onSubmit={(e) => expenseMutation.mutate(e)} className="space-y-4">
          <Input label="Category" value={catName} onChange={(e) => setCatName(e.target.value)} required />
          <Input label="Amount (₹)" type="number" value={expRupees} onChange={(e) => setExpRupees(e.target.value)} required />
          <Input label="Description" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} required />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isDirect} onChange={(e) => setIsDirect(e.target.checked)} />
            Direct Service Cost (chemicals/consumables)
          </label>
          <Button type="submit" loading={expenseMutation.isPending} className="w-full">
            Save Expense
          </Button>
        </form>
      </Modal>

      {utilitiesEnabled && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">Water &amp; Power Cost per Wash</h2>
              <p className="text-xs text-[var(--sf-text-muted)]">
                Avg Water:{' '}
                {utilAnalytics?.summary?.avgWaterLitresPerWash !== null &&
                utilAnalytics?.summary?.avgWaterLitresPerWash !== undefined
                  ? `${utilAnalytics.summary.avgWaterLitresPerWash} L/wash`
                  : 'No data yet'}{' '}
                · Avg Power:{' '}
                {utilAnalytics?.summary?.avgPowerUnitsPerWash !== null &&
                utilAnalytics?.summary?.avgPowerUnitsPerWash !== undefined
                  ? `${utilAnalytics.summary.avgPowerUnitsPerWash} kWh/wash`
                  : 'No data yet'}{' '}
                · Cost/Wash:{' '}
                {utilAnalytics?.summary?.avgUtilityCostPerWashPaise !== null &&
                utilAnalytics?.summary?.avgUtilityCostPerWashPaise !== undefined
                  ? formatINRFromPaise(utilAnalytics.summary.avgUtilityCostPerWashPaise)
                  : '—'}
              </p>
            </div>
            {(utilAnalytics?.summary?.leakAlerts?.length ?? 0) > 0 && (
              <Badge variant="coral">
                {utilAnalytics!.summary.leakAlerts.length} Leak / Spike Alert(s)
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap gap-2 items-end">
            <select
              value={utilType}
              onChange={(e) =>
                setUtilType(e.target.value as 'water_meter' | 'water_tanker' | 'electricity_meter')
              }
              className="min-h-[44px] px-3 rounded-xl bg-[var(--sf-surface-raised)] border border-[var(--sf-border)] text-xs"
            >
              <option value="water_meter">Water Meter (L)</option>
              <option value="water_tanker">Water Tanker (L)</option>
              <option value="electricity_meter">Electricity Meter (kWh)</option>
            </select>
            <Input
              label={utilType === 'water_tanker' ? 'Litres Delivered' : 'Meter Reading'}
              type="number"
              value={utilValue}
              onChange={(e) => setUtilValue(e.target.value)}
            />
            <Input
              label="Total Cost (₹)"
              type="number"
              value={utilCostRupees}
              onChange={(e) => setUtilCostRupees(e.target.value)}
            />
            <Button
              size="sm"
              loading={recordUtilityMutation.isPending}
              disabled={!utilValue}
              onClick={() => recordUtilityMutation.mutate()}
            >
              Record Reading
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
