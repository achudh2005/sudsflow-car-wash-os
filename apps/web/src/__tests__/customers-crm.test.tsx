import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OwnerCustomersPage } from '../pages/owner/OwnerCustomersPage';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(async (path: string) => {
    if (path === '/api/customers') {
      return [
        {
          id: 'cust-1',
          customerCode: 'CUST-0001',
          fullName: 'Basil Kurian',
          phone: '+919847556677',
          segment: 'vip',
          totalVisits: 8,
          totalSpentPaise: 640000,
        },
        {
          id: 'cust-2',
          customerCode: 'CUST-0002',
          fullName: 'Arjun Menon',
          phone: '+919847112233',
          segment: 'new',
          totalVisits: 1,
          totalSpentPaise: 50000,
        },
      ];
    }
    if (path === '/api/customers/cust-1') {
      return {
        id: 'cust-1',
        customerCode: 'CUST-0001',
        fullName: 'Basil Kurian',
        phone: '+919847556677',
        segment: 'vip',
        totalVisits: 8,
        totalSpentPaise: 640000,
        email: null,
        address: null,
        vehicles: [
          {
            id: 'veh-1',
            plateFormatted: 'KL 35 A 1234',
            brand: 'Maruti',
            model: 'Swift',
            category: 'hatchback',
          },
        ],
        orders: [
          {
            id: 'ord-1',
            orderNumber: 'ORD-001',
            status: 'delivered',
            totalPaise: 80000,
            createdAt: '2026-12-07T10:00:00Z',
          },
        ],
      };
    }
    return {};
  }),
}));

function renderCustomers() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <OwnerCustomersPage />
    </QueryClientProvider>,
  );
}

describe('Customer CRM 360 & DPDP Controls', () => {
  it('filters customers by segment and opens Customer 360 modal with DPDP actions', async () => {
    renderCustomers();
    expect(await screen.findByText('Basil Kurian')).toBeTruthy();
    expect(screen.getByText('Arjun Menon')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'VIP' }));
    expect(screen.getByText('Basil Kurian')).toBeTruthy();
    expect(screen.queryByText('Arjun Menon')).toBeNull();

    fireEvent.click(screen.getByText('Basil Kurian'));
    expect(await screen.findByText(/KL 35 A 1234/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export DPDP JSON/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Anonymize PII/i })).toBeTruthy();
  });
});
