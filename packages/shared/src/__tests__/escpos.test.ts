import { describe, expect, it } from 'vitest';
import {
  formatEscPosKeyTag,
  formatEscPosReceipt,
  formatEscPosTestPrint,
  formatEscPosTokenSlip,
} from '../utils/escpos.js';

describe('ESC/POS Thermal Printer Layouts', () => {
  it('generates 58mm and 80mm token slips with ESC/POS init and cut commands', () => {
    const out58 = formatEscPosTokenSlip({
      businessName: 'SudsFlow Studio',
      tokenNumber: 'TK-104',
      plateFormatted: 'KL 05 AB 1234',
      packageName: 'Foam & Wax',
      etaText: '25-35 mins',
      statusUrl: 'https://sudsflow.in/status/abc123',
      paperWidth: '58mm',
    });
    expect(out58.columns).toBe(32);
    expect(out58.bytes[0]).toBe(0x1b);
    expect(out58.bytes[1]).toBe(0x40);
    expect(out58.bytes[out58.bytes.length - 4]).toBe(0x1d);
    expect(out58.bytes[out58.bytes.length - 3]).toBe(0x56);
    expect(out58.previewText).toContain('KL 05 AB 1234');
    expect(out58.previewText).toContain('TK-104');

    const out80 = formatEscPosTokenSlip({
      businessName: 'SudsFlow Studio',
      tokenNumber: 'TK-104',
      plateFormatted: 'KL 05 AB 1234',
      packageName: 'Foam & Wax',
      etaText: '25-35 mins',
      statusUrl: 'https://sudsflow.in/status/abc123',
      paperWidth: '80mm',
    });
    expect(out80.columns).toBe(48);
  });

  it('generates key-tag label with QR payload', () => {
    const tag = formatEscPosKeyTag({
      businessName: 'SudsFlow Studio',
      keyTagNumber: 'KEY-19',
      plateFormatted: 'KL 01 CD 9999',
      statusUrl: 'https://sudsflow.in/status/key19',
      paperWidth: '58mm',
    });
    expect(tag.previewText).toContain('KEY-19');
    expect(tag.previewText).toContain('KL 01 CD 9999');
    expect(tag.bytes.length).toBeGreaterThan(40);
  });

  it('generates GST receipt with rupee formatting and UPI QR when balance due', () => {
    const receipt = formatEscPosReceipt({
      businessName: 'SudsFlow Studio',
      gstin: '32AABCU9603R1ZM',
      invoiceNumber: 'INV-2026-0001',
      issuedAtText: '09 Dec 2026',
      customerName: 'Arjun Nair',
      customerPhone: '+919847000001',
      plateFormatted: 'KL 05 AB 1234',
      items: [{ description: 'Foam Wash', quantity: 1, totalPaise: 59000 }],
      subtotalPaise: 50000,
      cgstPaise: 4500,
      sgstPaise: 4500,
      totalPaise: 59000,
      paidPaise: 0,
      paymentMode: 'upi',
      upiUri: 'upi://pay?pa=sudsflow@upi&am=590.00',
      paperWidth: '80mm',
    });
    expect(receipt.previewText).toContain('₹590.00');
    expect(receipt.previewText).toContain('CGST (9%)');
    expect(receipt.previewText).toContain('UPI QR:');
    const decoded = new TextDecoder().decode(receipt.bytes);
    expect(decoded).toContain('Rs.590.00');
  });

  it('generates test print output', () => {
    const test = formatEscPosTestPrint('RONGTA-RPP02N', '58mm');
    expect(test.previewText).toContain('RONGTA-RPP02N');
    expect(test.previewText).toContain('Print test OK');
  });
});
