import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ErrorBoundary } from '../components/layout/ErrorBoundary';
import { NotFoundPage, PermissionDeniedPage } from '../pages/public/StatusFallbackPages';
import { Button } from '../components/carwash/ui';

function Boom(): never {
  throw new Error('Test render failure');
}

describe('Phase 0 Foundation: ErrorBoundary, Fallbacks & Accessibility', () => {
  it('catches unexpected render errors in ErrorBoundary with recovery controls', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/Something went wrong/i)).toBeTruthy();
    expect(screen.getByText(/Test render failure/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reload Studio/i })).toBeTruthy();
    spy.mockRestore();
  });

  it('renders accessible PermissionDeniedPage and NotFoundPage', () => {
    render(
      <MemoryRouter>
        <PermissionDeniedPage />
        <NotFoundPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: /Permission Denied/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Bay Not Found/i })).toBeTruthy();
  });

  it('enforces >=48px default and >=64px staff touch target classes on Button', () => {
    render(
      <div>
        <Button>Standard Action</Button>
        <Button size="staff">Staff Primary Action</Button>
      </div>,
    );
    const stdBtn = screen.getByRole('button', { name: /Standard Action/i });
    const staffBtn = screen.getByRole('button', { name: /Staff Primary Action/i });
    expect(stdBtn.className).toContain('min-h-[48px]');
    expect(staffBtn.className).toContain('min-h-[64px]');
  });
});
