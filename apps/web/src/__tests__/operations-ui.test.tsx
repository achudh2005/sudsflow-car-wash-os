import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StaffRegisterPage } from '../pages/staff/StaffRegisterPage';
import { OwnerOrdersBoardPage } from '../pages/owner/OwnerOrdersBoardPage';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(async (path: string) => {
    if (path.startsWith('/api/packages')) {
      return {
        packages: [
          {
            id: '11111111-1111-1111-1111-111111111111',
            name: 'Foam & Shine',
            estimatedMinutes: 45,
            basePricePaise: 50000,
            promoPricePaise: null,
            categoryPrices: [],
          },
        ],
      };
    }
    if (path.startsWith('/api/orders')) {
      return [
        {
          id: '22222222-2222-2222-2222-222222222222',
          orderNumber: 'ORD-001',
          status: 'waiting',
          bayNumber: 'Bay 1',
          keyTagNumber: 'KT-1',
          plateFormatted: 'KL 35 A 1234',
          vehicleBrand: 'Maruti',
          vehicleModel: 'Swift',
          customerName: 'Basil Kurian',
          packageName: 'Foam & Shine',
          totalPaise: 50000,
        },
      ];
    }
    return [];
  }),
  ApiClientError: class extends Error {},
}));

function renderWithQuery(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 1 Operations UI: Damage Annotation & Board Actions', () => {
  it('supports selecting car zones and adding/removing damage annotations in StaffRegisterPage', () => {
    renderWithQuery(<StaffRegisterPage />);
    expect(screen.getByText(/Pre-Wash Damage Annotation/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Left Side' }));
    fireEvent.click(screen.getByRole('button', { name: /\+ Scratch on Left Side/i }));
    expect(screen.getByText(/1 noted/i)).toBeTruthy();

    fireEvent.click(screen.getByTitle(/Tap to remove/i));
    expect(screen.getByText(/0 noted/i)).toBeTruthy();
  });

  it('renders OwnerOrdersBoardPage Kanban/Bay/List views and Move modal transitions', async () => {
    renderWithQuery(<OwnerOrdersBoardPage />);
    expect(await screen.findByText('KL 35 A 1234')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    expect(await screen.findByText(/Update KL 35 A 1234/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Move to Washing Started/i })).toBeTruthy();
  });
});
