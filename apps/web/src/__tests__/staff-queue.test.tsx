import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StaffQueuePage } from '../pages/staff/StaffQueuePage';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(async () => [
    {
      id: 'ord-1',
      orderNumber: 'ORD-001',
      status: 'waiting',
      bayNumber: 'Bay 1',
      keyTagNumber: 'KT-1',
      plateFormatted: 'KL 35 A 1111',
      vehicleBrand: 'Maruti',
      vehicleModel: 'Swift',
      customerName: 'Basil',
      packageName: 'Foam Wash',
    },
    {
      id: 'ord-2',
      orderNumber: 'ORD-002',
      status: 'quality_check',
      bayNumber: 'Bay 2',
      keyTagNumber: 'KT-2',
      plateFormatted: 'KL 05 B 2222',
      vehicleBrand: 'Hyundai',
      vehicleModel: 'Creta',
      customerName: 'Arjun',
      packageName: 'Ceramic',
    },
  ]),
  ApiClientError: class extends Error {},
}));

describe('StaffQueuePage Stage Filters', () => {
  it('shows stage counts and filters vehicles by stage pill', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <StaffQueuePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('KL 35 A 1111')).toBeTruthy();
    expect(screen.getByText('KL 05 B 2222')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'QC (1)' }));
    expect(screen.getByText('KL 05 B 2222')).toBeTruthy();
    expect(screen.queryByText('KL 35 A 1111')).toBeNull();
  });
});
