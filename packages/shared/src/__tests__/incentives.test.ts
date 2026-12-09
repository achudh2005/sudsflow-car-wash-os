import { describe, expect, it } from 'vitest';
import { computeIncentivePayout } from '../utils/incentives.js';

describe('Staff Target & Incentive Calculator', () => {
  it('awards extra-car and zero-rework bonus when target is exceeded cleanly', () => {
    const res = computeIncentivePayout({
      carsCredited: 12.5, // multi-employee fractional contributions
      reworkCount: 0,
      targetCars: 10,
      bonusPerExtraCarPaise: 5000,
      zeroReworkBonusPaise: 15000,
    });
    expect(res.targetHit).toBe(true);
    expect(res.extraCars).toBe(2);
    expect(res.extraCarBonusPaise).toBe(10000);
    expect(res.qualityBonusPaise).toBe(15000);
    expect(res.totalIncentivePaise).toBe(25000);
  });

  it('subtracts rework from credited cars and disqualifies zero-rework bonus', () => {
    const res = computeIncentivePayout({
      carsCredited: 12,
      reworkCount: 1,
      targetCars: 10,
      bonusPerExtraCarPaise: 5000,
      zeroReworkBonusPaise: 15000,
      reworkPenaltyPaise: 2500,
    });
    expect(res.netCars).toBe(11);
    expect(res.extraCars).toBe(1);
    expect(res.qualityBonusPaise).toBe(0);
    expect(res.penaltyPaise).toBe(2500);
    expect(res.totalIncentivePaise).toBe(2500);
  });

  it('returns zero when below target', () => {
    const res = computeIncentivePayout({
      carsCredited: 6,
      reworkCount: 0,
      targetCars: 10,
      bonusPerExtraCarPaise: 5000,
      zeroReworkBonusPaise: 15000,
    });
    expect(res.targetHit).toBe(false);
    expect(res.totalIncentivePaise).toBe(0);
  });
});
