import { describe, expect, it } from 'vitest';
import {
  analyzePaintCondition,
  computeChemicalDosage,
  computeChurnRisk,
  computeDynamicPriceMultiplier,
  computeEcoSavings,
  computeGlossDelta,
  computeStaffWorkloadScore,
  CUSTOMER_TRANSLATIONS,
  parseVoiceWashCommand,
  recommendOptimalBay,
  recommendPackage,
  simulateQueueDrain,
} from '../utils/futuristic.js';

describe('Futuristic Features Pure Engines (21-70)', () => {
  it('analyzes paint condition and parses voice commands', () => {
    const paint = analyzePaintCondition({
      paintType: 'matte',
      daysSinceLastWash: 35,
      parkedOutdoors: true,
      monsoonSeason: true,
    });
    expect(paint.severity).toBe('high');
    expect(paint.recommendation).toContain('Matte');

    expect(parseVoiceWashCommand('Start wash now').intent).toBe('start_wash');
    expect(parseVoiceWashCommand('Lookup KL 05 AB 1234')).toEqual({
      intent: 'plate_lookup',
      plateCandidate: 'KL05AB1234',
    });
  });

  it('computes real eco savings, chemical dosage, bay load balance, queue drain, and churn', () => {
    expect(computeEcoSavings({ studioLitresUsed: null }).available).toBe(false);
    expect(computeEcoSavings({ studioLitresUsed: 110 }).litresSaved).toBe(150);

    const dose = computeChemicalDosage({ category: 'suv', dirtLevel: 'heavy' });
    expect(dose.snowFoamMl).toBeGreaterThan(90);

    expect(
      recommendOptimalBay([
        { bayNumber: 'Bay 1', activeJobs: 2, outOfService: false },
        { bayNumber: 'Bay 2', activeJobs: 0, outOfService: true },
        { bayNumber: 'Bay 3', activeJobs: 1, outOfService: false },
      ]),
    ).toBe('Bay 3');

    expect(
      simulateQueueDrain({ queueLength: 6, activeBays: 2, avgMinutesPerCar: 30, extraStaffBoostPct: 25 })
        .totalDrainMinutes,
    ).toBe(72);

    expect(computeDynamicPriceMultiplier(20).multiplier).toBe(0.9);
    expect(computeChurnRisk({ daysSinceLastVisit: 70, totalVisits: 1, lastRating: 3 }).riskLevel).toBe(
      'high',
    );
    expect(computeStaffWorkloadScore(7, 6).needsBreak).toBe(true);
    expect(computeGlossDelta(42, 95).improvementPct).toBe(53);
    expect(CUSTOMER_TRANSLATIONS.hi.title).toBeTruthy();
    expect(
      recommendPackage({ parkedOutdoors: true, daysSinceWash: 30, hasPetsOrKids: false })
        .recommendedTier,
    ).toBe('deep_detail_ceramic');
  });
});
