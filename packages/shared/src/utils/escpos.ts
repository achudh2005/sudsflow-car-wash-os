export type ThermalPaperWidth = '58mm' | '80mm';

export interface EscPosOutput {
  bytes: Uint8Array;
  previewText: string;
  columns: number;
}

export interface TokenSlipInput {
  businessName: string;
  tokenNumber: string;
  plateFormatted: string;
  packageName: string;
  etaText: string;
  statusUrl: string;
  language?: 'en' | 'ml';
  paperWidth?: ThermalPaperWidth;
}

export interface KeyTagInput {
  businessName: string;
  keyTagNumber: string;
  plateFormatted: string;
  statusUrl: string;
  paperWidth?: ThermalPaperWidth;
}

export interface ThermalReceiptInput {
  businessName: string;
  gstin?: string | null;
  addressLine?: string | null;
  invoiceNumber: string;
  issuedAtText: string;
  customerName: string;
  customerPhone: string;
  plateFormatted: string;
  items: Array<{ description: string; quantity: number; totalPaise: number }>;
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  totalPaise: number;
  paidPaise: number;
  paymentMode?: string;
  upiUri?: string | null;
  language?: 'en' | 'ml';
  paperWidth?: ThermalPaperWidth;
}

const ESC = 0x1b;
const GS = 0x1d;

function colsForWidth(width: ThermalPaperWidth = '80mm'): number {
  return width === '58mm' ? 32 : 48;
}

function padLine(left: string, right: string, cols: number): string {
  const maxLeft = Math.max(1, cols - right.length - 1);
  const trimmedLeft = left.length > maxLeft ? left.slice(0, maxLeft) : left;
  const spaces = Math.max(1, cols - trimmedLeft.length - right.length);
  return `${trimmedLeft}${' '.repeat(spaces)}${right}`;
}

function centerLine(text: string, cols: number): string {
  if (text.length >= cols) return text.slice(0, cols);
  const pad = Math.floor((cols - text.length) / 2);
  return `${' '.repeat(pad)}${text}`;
}

function formatEscPosRupee(paise: number): string {
  const rupees = (paise / 100).toFixed(2);
  return `Rs.${rupees}`;
}

function formatPreviewRupee(paise: number): string {
  const rupees = (paise / 100).toFixed(2);
  return `₹${rupees}`;
}

function encodeEscPosPayload(lines: string[], qrData?: string): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: number[] = [
    ESC, 0x40, // Initialize printer
    ESC, 0x74, 0x00, // Code page PC437
  ];

  for (const line of lines) {
    const encoded = encoder.encode(`${line}\n`);
    for (const b of encoded) chunks.push(b);
  }

  if (qrData) {
    const qrBytes = encoder.encode(qrData);
    const len = qrBytes.length + 3;
    const pL = len & 0xff;
    const pH = (len >> 8) & 0xff;
    // Center align QR
    chunks.push(ESC, 0x61, 0x01);
    // QR model 2, size 5, error correction M
    chunks.push(GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
    chunks.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x05);
    chunks.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31);
    chunks.push(GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...qrBytes);
    chunks.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);
    chunks.push(ESC, 0x61, 0x00);
  }

  // Feed and partial cut
  chunks.push(0x0a, 0x0a, 0x0a, GS, 0x56, 0x42, 0x00);
  return new Uint8Array(chunks);
}

export function formatEscPosTokenSlip(input: TokenSlipInput): EscPosOutput {
  const cols = colsForWidth(input.paperWidth);
  const sep = '-'.repeat(cols);
  const title = input.language === 'ml' ? 'വാഷ് ടോക്കൺ / WASH TOKEN' : 'WASH TOKEN SLIP';
  const lines = [
    centerLine(input.businessName, cols),
    centerLine(title, cols),
    sep,
    padLine('Token #', input.tokenNumber, cols),
    padLine('Vehicle', input.plateFormatted, cols),
    padLine('Package', input.packageName, cols),
    padLine('Est. Ready', input.etaText, cols),
    sep,
    centerLine('Track Live Status:', cols),
    input.statusUrl,
  ];
  return {
    bytes: encodeEscPosPayload(lines, input.statusUrl),
    previewText: lines.join('\n'),
    columns: cols,
  };
}

export function formatEscPosKeyTag(input: KeyTagInput): EscPosOutput {
  const cols = colsForWidth(input.paperWidth);
  const sep = '-'.repeat(cols);
  const lines = [
    centerLine(input.businessName, cols),
    centerLine('KEY TAG', cols),
    sep,
    padLine('Key Tag', input.keyTagNumber, cols),
    padLine('Plate', input.plateFormatted, cols),
    sep,
    input.statusUrl,
  ];
  return {
    bytes: encodeEscPosPayload(lines, input.statusUrl),
    previewText: lines.join('\n'),
    columns: cols,
  };
}

export function formatEscPosReceipt(input: ThermalReceiptInput): EscPosOutput {
  const cols = colsForWidth(input.paperWidth);
  const sep = '-'.repeat(cols);
  const duePaise = Math.max(0, input.totalPaise - input.paidPaise);

  const buildLines = (rupeeFn: (p: number) => string): string[] => {
    const out: string[] = [
      centerLine(input.businessName, cols),
      ...(input.addressLine ? [centerLine(input.addressLine, cols)] : []),
      ...(input.gstin ? [centerLine(`GSTIN: ${input.gstin}`, cols)] : []),
      sep,
      padLine('Invoice', input.invoiceNumber, cols),
      padLine('Date', input.issuedAtText, cols),
      padLine('Customer', input.customerName, cols),
      padLine('Vehicle', input.plateFormatted, cols),
      sep,
      ...input.items.map((it) =>
        padLine(`${it.description} x${it.quantity}`, rupeeFn(it.totalPaise), cols),
      ),
      sep,
      padLine('Subtotal', rupeeFn(input.subtotalPaise), cols),
      padLine('CGST (9%)', rupeeFn(input.cgstPaise), cols),
      padLine('SGST (9%)', rupeeFn(input.sgstPaise), cols),
      padLine('GRAND TOTAL', rupeeFn(input.totalPaise), cols),
      padLine('Paid', rupeeFn(input.paidPaise), cols),
      padLine('Balance', rupeeFn(duePaise), cols),
      ...(input.paymentMode ? [padLine('Mode', input.paymentMode.toUpperCase(), cols)] : []),
      sep,
      centerLine(
        input.language === 'ml' ? 'നന്ദി! വീണ്ടും വരൂ' : 'Thank you! Drive clean.',
        cols,
      ),
    ];
    return out;
  };

  const escLines = buildLines(formatEscPosRupee);
  const previewLines = buildLines(formatPreviewRupee);
  if (input.upiUri && duePaise > 0) {
    previewLines.push(`UPI QR: ${input.upiUri}`);
  }

  return {
    bytes: encodeEscPosPayload(escLines, duePaise > 0 ? (input.upiUri ?? undefined) : undefined),
    previewText: previewLines.join('\n'),
    columns: cols,
  };
}

export function formatEscPosTestPrint(
  printerName: string,
  paperWidth: ThermalPaperWidth = '80mm',
): EscPosOutput {
  const cols = colsForWidth(paperWidth);
  const sep = '='.repeat(cols);
  const lines = [
    centerLine('SUDSFLOW THERMAL TEST', cols),
    sep,
    padLine('Printer', printerName, cols),
    padLine('Width', paperWidth, cols),
    padLine('Columns', String(cols), cols),
    padLine('Currency', 'Rs.100.00 / INR', cols),
    sep,
    centerLine('Print test OK', cols),
  ];
  return {
    bytes: encodeEscPosPayload(lines),
    previewText: lines.join('\n'),
    columns: cols,
  };
}
