import { describe, expect, it } from 'vitest';
import { computeDailyUtilityMetrics, computeMeterDelta } from '../utils/utilities.js';

describe('Water & Power Cost Calculator', () => {
  it('handles normal meter increments and meter rollover', () => {
    expect(computeMeterDelta({ previousReading: 1200, currentReading: 1850 })).toBe(650);
    expect(computeMeterDelta({ previousReading: 99950, currentReading: 120 })).toBe(170);
  });

  it('computes per-wash metrics and flags leaks on zero-wash or spike days', () => {
    const normal = computeDailyUtilityMetrics({
      waterLitres: 1200,
      powerUnitsKwh: 30,
      totalCostPaise: 45000,
      washesCount: 10,
      benchmarkLitresPerWash: 140,
    });
    expect(normal.waterLitresPerWash).toBe(120);
    expect(normal.powerUnitsPerWash).toBe(3);
    expect(normal.costPerWashPaise).toBe(4500);
    expect(normal.leakSuspected).toBe(false);

    const zeroWashLeak = computeDailyUtilityMetrics({
      waterLitres: 900,
      powerUnitsKwh: 2,
      totalCostPaise: 10000,
      washesCount: 0,
    });
    expect(zeroWashLeak.leakSuspected).toBe(true);
    expect(zeroWashLeak.waterLitresPerWash).toBeNull();

    const spikeLeak = computeDailyUtilityMetrics({
      waterLitres: 2500,
      powerUnitsKwh: 20,
      totalCostPaise: 50000,
      washesCount: 10,
      benchmarkLitresPerWash: 140,
    });
    expect(spikeLeak.leakSuspected).toBe(true);
  });
});
