import { describe, expect, it } from 'vitest';
import {
  formatDateIST,
  formatIndianPlate,
  formatINRFromPaise,
  isValidIndianPlate,
  isValidPhoneE164,
  normalizeIndianPlate,
  normalizePhoneE164,
  rupeesToPaise,
} from '../utils/india.js';

describe('Indian locale & business utilities', () => {
  it('normalizes and validates standard, BH-series, and legacy plates', () => {
    expect(normalizeIndianPlate('kl-05 ab 1234')).toBe('KL05AB1234');
    expect(formatIndianPlate('KL05AB1234')).toBe('KL 05 AB 1234');
    expect(isValidIndianPlate('KL 05 AB 1234')).toBe(true);

    expect(normalizeIndianPlate('22 bh 1234 aa')).toBe('22BH1234AA');
    expect(formatIndianPlate('22BH1234AA')).toBe('22 BH 1234 AA');
    expect(isValidIndianPlate('22 BH 1234 AA')).toBe(true);

    expect(isValidIndianPlate('KLE 1234')).toBe(true);
    expect(isValidIndianPlate('INVALID')).toBe(false);
  });

  it('normalizes and validates E.164 Indian mobile numbers', () => {
    expect(normalizePhoneE164('9876543210')).toBe('+919876543210');
    expect(normalizePhoneE164('098765 43210')).toBe('+919876543210');
    expect(isValidPhoneE164('9876543210')).toBe(true);
    expect(isValidPhoneE164('1234567890')).toBe(false);
    expect(isValidPhoneE164('+971501234567')).toBe(true);
  });

  it('formats INR paise with Indian grouping and converts rupees safely', () => {
    expect(formatINRFromPaise(12500000)).toBe('₹1,25,000');
    expect(formatINRFromPaise(49950)).toBe('₹499.50');
    expect(formatINRFromPaise(-25000)).toBe('-₹250');
    expect(rupeesToPaise('1250.75')).toBe(125075);
    expect(() => formatINRFromPaise(12.5)).toThrow();
  });

  it('formats IST dates as DD MMM YYYY', () => {
    expect(formatDateIST('2026-12-05T05:00:00.000Z')).toBe('05 Dec 2026');
  });
});
