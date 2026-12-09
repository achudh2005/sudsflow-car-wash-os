import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WashReportCardPage } from '../pages/public/WashReportCardPage';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(async (path: string) => {
    if (path.includes('expired')) {
      throw new Error('This Digital Wash Report Card link has expired.');
    }
    return {
      orderNumber: 'ORD-042',
      customerFirstName: 'Basil',
      preferredLanguage: 'en',
      washCount: 6,
      maskedPlate: 'KL 05 •• 1234',
      vehicle: { brand: 'Honda', model: 'City', category: 'sedan' },
      packageName: 'Foam & Wax',
      includedServices: ['Snow Foam Wash', 'Interior Vacuum'],
      durationMinutes: 42,
      qualityCheck: {
        passed: true,
        items: [{ itemId: 'q1', label: 'Glass streak-free', ok: true }],
      },
      photos: [],
      studioName: 'ABC Car Wash Studio',
      googleReviewUrl: 'https://g.page/r/example/review',
    };
  }),
}));

function renderRoute(token: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/report-card/${token}`]}>
        <Routes>
          <Route path="/report-card/:token" element={<WashReportCardPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Feature 5 UI: Digital Wash Report Card', () => {
  it('renders masked plate, QC checklist, and 5-star Google review button', async () => {
    renderRoute('valid-token');
    expect(await screen.findByText('KL 05 •• 1234')).toBeTruthy();
    expect(screen.getByText(/Wash #6 completed/i)).toBeTruthy();
    expect(screen.getByText(/Glass streak-free/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Leave 5★ Review/i })).toBeTruthy();
  });

  it('shows graceful expiry state when link is expired', async () => {
    renderRoute('expired-token');
    expect(await screen.findByText(/Report Card Expired/i)).toBeTruthy();
  });
});
