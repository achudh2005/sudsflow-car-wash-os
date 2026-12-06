import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from '../pages/auth/LoginPage';
import { StaffDashboardPage } from '../pages/staff/StaffDashboardPage';
import { OwnerDashboardPage } from '../pages/owner/OwnerDashboardPage';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('UI Baseline Parity & Selectors', () => {
  it('renders LoginPage with stable data-testid selectors', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByTestId('login-form')).toBeTruthy();
    expect(screen.getByTestId('login-identifier')).toBeTruthy();
    expect(screen.getByTestId('login-password')).toBeTruthy();
    expect(screen.getByTestId('login-submit')).toBeTruthy();
  });

  it('renders StaffDashboardPage with Quick Vehicle Check-In CTA', () => {
    renderWithProviders(<StaffDashboardPage />);
    expect(screen.getByTestId('staff-quick-checkin-cta')).toBeTruthy();
  });

  it('renders OwnerDashboardPage with KPI grid', () => {
    renderWithProviders(<OwnerDashboardPage />);
    expect(screen.getByTestId('owner-kpi-grid')).toBeTruthy();
  });
});
