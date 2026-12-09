import { useState } from 'react';
import { formatDateIST, formatEscPosReceipt, formatINRFromPaise } from '@sudsflow/shared';
import { shareOrDownloadTextFile } from '../../lib/native';
import { getSavedPrinter, printEscPosOrQueue } from '../../lib/printer';
import { Badge, Button, Modal } from './ui';

export interface InvoiceDetailPayload {
  invoice: {
    id: string;
    invoiceNumber: string;
    financialYear: string;
    subtotalPaise: number;
    discountPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    taxPaise: number;
    totalPaise: number;
    paidPaise: number;
    status: string;
    issuedAt: string;
  };
  customer: { fullName: string; phone: string };
  vehicle: { plateFormatted: string; brand: string; model: string };
  items: Array<{
    id: string;
    description: string;
    hsnSacCode?: string | null;
    quantity: number;
    unitPricePaise: number;
    totalPaise: number;
  }>;
  settings?: {
    businessName?: string | null;
    gstin?: string | null;
    upiId?: string | null;
    addressLine1?: string | null;
    phone?: string | null;
  } | null;
  upiUri?: string | null;
}

export function InvoicePrintModal({
  open,
  onClose,
  detail,
}: {
  open: boolean;
  onClose: () => void;
  detail: InvoiceDetailPayload | null;
}) {
  const [format, setFormat] = useState<'a4' | 'thermal80' | 'thermal58'>('a4');
  const [thermalStatus, setThermalStatus] = useState<string | null>(null);

  if (!detail) return null;

  const duePaise = Math.max(0, detail.invoice.totalPaise - detail.invoice.paidPaise);
  const businessName = detail.settings?.businessName || 'SudsFlow Car Wash Studio';

  const handleDownloadText = async () => {
    const lines = [
      businessName,
      detail.settings?.gstin ? `GSTIN: ${detail.settings.gstin}` : '',
      `Invoice: ${detail.invoice.invoiceNumber} (${detail.invoice.status.toUpperCase()})`,
      `Date: ${formatDateIST(detail.invoice.issuedAt)}`,
      `Customer: ${detail.customer.fullName} (${detail.customer.phone})`,
      `Vehicle: ${detail.vehicle.plateFormatted} - ${detail.vehicle.brand} ${detail.vehicle.model}`,
      '--------------------------------',
      ...detail.items.map(
        (it) => `${it.description} x${it.quantity}: ${formatINRFromPaise(it.totalPaise)}`,
      ),
      '--------------------------------',
      `Subtotal: ${formatINRFromPaise(detail.invoice.subtotalPaise)}`,
      `CGST (9%): ${formatINRFromPaise(detail.invoice.cgstPaise)}`,
      `SGST (9%): ${formatINRFromPaise(detail.invoice.sgstPaise)}`,
      `Total: ${formatINRFromPaise(detail.invoice.totalPaise)}`,
      `Paid: ${formatINRFromPaise(detail.invoice.paidPaise)} | Balance: ${formatINRFromPaise(duePaise)}`,
      detail.upiUri ? `UPI Pay Link: ${detail.upiUri}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    await shareOrDownloadTextFile({
      filename: `${detail.invoice.invoiceNumber}.txt`,
      content: lines,
      mimeType: 'text/plain',
      title: businessName,
    });
  };

  const handleThermalPrint = async () => {
    const saved = getSavedPrinter();
    const width = format === 'thermal58' ? '58mm' : saved?.paperWidth ?? '80mm';
    const esc = formatEscPosReceipt({
      businessName,
      gstin: detail.settings?.gstin,
      addressLine: detail.settings?.addressLine1,
      invoiceNumber: detail.invoice.invoiceNumber,
      issuedAtText: formatDateIST(detail.invoice.issuedAt),
      customerName: detail.customer.fullName,
      customerPhone: detail.customer.phone,
      plateFormatted: detail.vehicle.plateFormatted,
      items: detail.items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        totalPaise: it.totalPaise,
      })),
      subtotalPaise: detail.invoice.subtotalPaise,
      cgstPaise: detail.invoice.cgstPaise,
      sgstPaise: detail.invoice.sgstPaise,
      totalPaise: detail.invoice.totalPaise,
      paidPaise: detail.invoice.paidPaise,
      upiUri: detail.upiUri,
      paperWidth: width,
    });
    const res = await printEscPosOrQueue({
      title: `Receipt ${detail.invoice.invoiceNumber}`,
      filename: `${detail.invoice.invoiceNumber}-${width}.txt`,
      previewText: esc.previewText,
      bytes: esc.bytes,
    });
    setThermalStatus(res.message);
  };

  return (
    <Modal open={open} onClose={onClose} title={`Invoice ${detail.invoice.invoiceNumber}`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex gap-1.5">
            {(
              [
                ['a4', 'A4 GST'],
                ['thermal80', '80mm Thermal'],
                ['thermal58', '58mm Thermal'],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={format === key ? 'primary' : 'secondary'}
                onClick={() => setFormat(key)}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => void handleThermalPrint()}>
              Thermal Print (ESC/POS)
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void handleDownloadText()}>
              Share / Save
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              Print
            </Button>
          </div>
        </div>
        {thermalStatus && (
          <div className="text-xs text-[var(--sf-text-muted)] px-3 py-2 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)]">
            {thermalStatus}
          </div>
        )}

        <div
          className={`mx-auto rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface-raised)] p-5 space-y-4 ${
            format === 'thermal58'
              ? 'max-w-[260px] font-mono text-xs'
              : format === 'thermal80'
                ? 'max-w-[330px] font-mono text-xs'
                : 'w-full text-sm'
          }`}
        >
          <div className="flex items-start justify-between gap-2 border-b border-[var(--sf-border)] pb-3">
            <div>
              <div className="font-extrabold text-base">{businessName}</div>
              {detail.settings?.addressLine1 && (
                <div className="text-xs text-[var(--sf-text-muted)]">
                  {detail.settings.addressLine1}
                </div>
              )}
              {detail.settings?.gstin && (
                <div className="text-xs text-[var(--sf-text-muted)]">
                  GSTIN: {detail.settings.gstin}
                </div>
              )}
            </div>
            <Badge variant={duePaise === 0 ? 'mint' : 'gold'}>
              {detail.invoice.status.toUpperCase()}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <div className="text-[var(--sf-text-muted)]">Billed To</div>
              <div className="font-semibold">{detail.customer.fullName}</div>
              <div>{detail.vehicle.plateFormatted}</div>
            </div>
            <div className="text-right">
              <div className="text-[var(--sf-text-muted)]">Invoice #</div>
              <div className="font-mono font-bold">{detail.invoice.invoiceNumber}</div>
              <div>{formatDateIST(detail.invoice.issuedAt)}</div>
            </div>
          </div>

          <div className="border-t border-b border-[var(--sf-border)] py-2 space-y-1.5">
            {detail.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2">
                <span>
                  {item.description} × {item.quantity}
                </span>
                <span className="tabular-nums font-semibold">
                  {formatINRFromPaise(item.totalPaise)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--sf-text-muted)]">Subtotal</span>
              <span className="tabular-nums">{formatINRFromPaise(detail.invoice.subtotalPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--sf-text-muted)]">CGST (9%)</span>
              <span className="tabular-nums">{formatINRFromPaise(detail.invoice.cgstPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--sf-text-muted)]">SGST (9%)</span>
              <span className="tabular-nums">{formatINRFromPaise(detail.invoice.sgstPaise)}</span>
            </div>
            <div className="flex justify-between text-sm font-extrabold pt-1 border-t border-[var(--sf-border)]">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINRFromPaise(detail.invoice.totalPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--sf-text-muted)]">Balance Due</span>
              <span className="tabular-nums font-bold">{formatINRFromPaise(duePaise)}</span>
            </div>
          </div>

          {detail.upiUri && duePaise > 0 && (
            <div className="p-3 rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] text-xs space-y-1">
              <div className="font-semibold">Exact-Amount UPI Payment</div>
              <a
                href={detail.upiUri}
                className="text-[var(--sf-accent)] underline break-all"
              >
                Pay {formatINRFromPaise(duePaise)} via UPI
              </a>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
