import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DesignSystemPage } from '../pages/DesignSystemPage';

describe('Car Wash Design System', () => {
  it('renders /design showcase with custom vehicle silhouettes and loaders', () => {
    render(
      <MemoryRouter>
        <DesignSystemPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/SudsFlow Design System/i)).toBeTruthy();
    expect(screen.getAllByText(/Ready for Pickup/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Hatchback/i)).toBeTruthy();
  });
});
