import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlateScannerModal } from '../components/carwash/PlateScannerModal';

describe('Feature 1: PlateScannerModal', () => {
  it('parses OCR text, offers O/0 confusion swap, and confirms plate without auto-submitting', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(<PlateScannerModal open onClose={onClose} onConfirm={onConfirm} />);

    const ocrInput = screen.getByLabelText(/Recognized OCR Text/i);
    fireEvent.change(ocrInput, { target: { value: 'KL O5 AB 1234' } });

    const altBtn = screen.getByRole('button', { name: /Try KL 05 AB 1234/i });
    fireEvent.click(altBtn);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Use This Plate/i }));
    expect(onConfirm).toHaveBeenCalledWith('KL 05 AB 1234', undefined);
    expect(onClose).toHaveBeenCalled();
  });
});
