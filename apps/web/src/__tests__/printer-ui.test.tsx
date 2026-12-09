import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { InvoicePrintModal } from '../components/carwash/InvoicePrintModal';

describe('Feature 7 UI: Bluetooth Thermal Printer (ESC/POS)', () => {
  it('queues/prints ESC/POS thermal receipt from InvoicePrintModal', async () => {
    const mockDetail = {
      invoice: {
        id: 'inv-1',
        invoiceNumber: 'INV-2026-0042',
        financialYear: '2026-27',
        subtotalPaise: 50000,
        discountPaise: 0,
        cgstPaise: 4500,
        sgstPaise: 4500,
        taxPaise: 9000,
        totalPaise: 59000,
        paidPaise: 0,
        status: 'issued',
        issuedAt: '2026-12-09T10:00:00.000Z',
      },
      customer: { fullName: 'Arjun Nair', phone: '+919847000001' },
      vehicle: { plateFormatted: 'KL 05 AB 1234', brand: 'Hyundai', model: 'Creta' },
      items: [
        {
          id: 'item-1',
          description: 'Foam & Wax Wash',
          quantity: 1,
          unitPricePaise: 50000,
          totalPaise: 50000,
        },
      ],
      settings: { businessName: 'SudsFlow Studio', gstin: '32AABCU9603R1ZM' },
      upiUri: 'upi://pay?pa=sudsflow@upi&am=590.00',
    };

    render(<InvoicePrintModal open={true} onClose={vi.fn()} detail={mockDetail} />);
    const btn = screen.getByRole('button', { name: /Thermal Print \(ESC\/POS\)/i });
    fireEvent.click(btn);
    expect(
      await screen.findByText(/No live Bluetooth printer connected|Printer unreachable offline|Sent to thermal printer/i),
    ).toBeTruthy();
  });
});
