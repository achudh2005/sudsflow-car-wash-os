import { describe, expect, it } from 'vitest';
import { computeSmartEta, evaluateDelaySeverity } from '../utils/eta.js';

describe('Feature 2: Smart ETA & Delay Predictor', () => {
  it('uses fallback duration when < 20 historical samples exist', () => {
    const res = computeSmartEta({
      historicalMinutes: [30, 35, 40],
      fallbackMinutes: 45,
      queueLength: 0,
      activeStaffCount: 2,
      now: new Date('2026-12-09T10:00:00Z'),
    });
    expect(res.usedFallback).toBe(true);
    expect(res.expectedMinutes).toBe(45);
    expect(res.rangeLabel).toContain('about');
    expect(new Date(res.estimatedReadyAt).getTime()).toBeGreaterThan(
      new Date('2026-12-09T10:00:00Z').getTime(),
    );
  });

  it('uses median duration when >= 20 samples exist and adjusts for queue/staff/peak', () => {
    const history = Array.from({ length: 22 }, (_, i) => 30 + (i % 5));
    const res = computeSmartEta({
      historicalMinutes: history,
      fallbackMinutes: 60,
      queueLength: 4,
      activeStaffCount: 2,
      hourOfDayIst: 11,
    });
    expect(res.usedFallback).toBe(false);
    expect(res.usedHistorySampleCount).toBe(22);
    expect(res.expectedMinutes).toBeGreaterThan(32);
  });

  it('evaluates amber and red delay severities', () => {
    const base = new Date('2026-12-09T10:00:00Z');
    expect(
      evaluateDelaySeverity({
        promisedAt: base,
        projectedAt: new Date(base.getTime() + 5 * 60_000),
      }).severity,
    ).toBe('on_track');

    expect(
      evaluateDelaySeverity({
        promisedAt: base,
        projectedAt: new Date(base.getTime() + 15 * 60_000),
      }).severity,
    ).toBe('amber');

    expect(
      evaluateDelaySeverity({
        promisedAt: base,
        projectedAt: new Date(base.getTime() + 30 * 60_000),
      }).severity,
    ).toBe('red');
  });
});
