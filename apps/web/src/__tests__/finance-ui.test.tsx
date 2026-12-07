import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { InvoicePrintModal, type InvoiceDetailPayload } from '../components/carwash/InvoicePrintModal';

const sampleDetail: InvoiceDetailPayload = {
  invoice: {
    id: 'inv-1',
    invoiceNumber: 'INV/2026-27/0001',
    financialYear: '2026-27',
    subtotalPaise: 50000,
    discountPaise: 0,
    cgstPaise: 4500,
    sgstPaise: 4500,
    taxPaise: 9000,
    totalPaise: 59000,
    paidPaise: 0,
    status: 'issued',
    issuedAt: '2026-12-07T10:00:00Z',
  },
  customer: { fullName: 'Basil Kurian', phone: '+919847556677' },
  vehicle: { plateFormatted: 'KL 35 A 1234', brand: 'Maruti', model: 'Swift' },
  items: [
    {
      id: 'item-1',
      description: 'Foam & Shine',
      quantity: 1,
      unitPricePaise: 50000,
      totalPaise: 50000,
    },
  ],
  settings: {
    businessName: 'ABC Car Wash Studio',
    gstin: '32AABCA1234F1Z5',
    upiId: 'abccarwash@okicici',
    addressLine1: 'Pala, Kerala',
  },
  upiUri: 'upi://pay?pa=abccarwash@okicici&am=590.00&cu=INR',
};

describe('Phase 2 Finance UI: A4 & Thermal Invoice + UPI Link', () => {
  it('renders A4 GST invoice, switches to 80mm/58mm thermal views, and shows UPI payment link', () => {
    render(<InvoicePrintModal open onClose={vi.fn()} detail={sampleDetail} />);
    expect(screen.getByText('INV/2026-27/0001')).toBeTruthy();
    expect(screen.getByText(/CGST \(9%\)/i)).toBeTruthy();
    expect(screen.getByText(/Pay ₹590 via UPI/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '80mm Thermal' }));
    expect(screen.getByText(/Grand Total/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '58mm Thermal' }));
    expect(screen.getByText(/ABC Car Wash Studio/i)).toBeTruthy();
  });
});
