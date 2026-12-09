import { describe, expect, it } from 'vitest';
import {
  formatDateIST,
  formatIndianPlate,
  formatINRFromPaise,
  isValidIndianPlate,
  isValidPhoneE164,
  normalizeIndianPlate,
  normalizePhoneE164,
  parseScannedPlateText,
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

  it('parses noisy/multi-line OCR plates and validates 30+ real-format Indian plates', () => {
    const samples = [
      'KL 01 AA 1',
      'KL 05 AB 1234',
      'KL 35 B 999',
      'KL 07 CX 4321',
      'KL 14 Z 7',
      'KA 01 MJ 2020',
      'KA 05 NB 8888',
      'KA 51 MD 1234',
      'MH 01 DE 4567',
      'MH 12 PQ 9001',
      'MH 43 AZ 321',
      'TN 09 CK 7777',
      'TN 37 DQ 555',
      'DL 3C AB 1234',
      'DL 01 CA 9999',
      'AP 09 BX 4444',
      'TS 07 EX 1001',
      'GJ 01 XY 2468',
      'RJ 14 CU 1357',
      'UP 32 KP 8080',
      'WB 02 AN 6543',
      'PB 10 FV 1122',
      'HR 26 DK 8337',
      'GA 07 K 4321',
      'PY 01 CQ 0009',
      '22 BH 1234 AA',
      '23 BH 5678 Z',
      '24 BH 0001 AB',
      'KLE 1234',
      'KL 35 ABC 1234',
    ];
    for (const s of samples) {
      expect(isValidIndianPlate(s)).toBe(true);
    }

    const twoLine = parseScannedPlateText('IND\nKL 05\nAB 1234');
    expect(twoLine.bestMatch).toBe('KL 05 AB 1234');
    expect(twoLine.candidates[0]?.valid).toBe(true);

    const confused = parseScannedPlateText('KL O5 AB 1234');
    expect(confused.candidates[0]?.confusionAlternatives).toContain('KL 05 AB 1234');
  });
});
