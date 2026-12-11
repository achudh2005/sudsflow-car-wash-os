import { describe, expect, it } from 'vitest';
import { computeForecastMape, forecastNext14Days } from '../utils/forecast.js';

describe('Demand Forecast & Staffing Planner', () => {
  it('marks <8 weeks as collectingData and produces 14-day confidence bands & festival lift', () => {
    const history = Array.from({ length: 14 }, (_, idx) => {
      const d = new Date(Date.UTC(2026, 10, 1 + idx));
      const isSat = d.getUTCDay() === 6;
      return {
        date: d.toISOString().slice(0, 10),
        carsCount: isSat ? 24 : 10,
      };
    });

    const festivals = new Set(['2026-11-20']);
    const res = forecastNext14Days(history, '2026-11-15', 6, festivals);
    expect(res.collectingData).toBe(true);
    expect(res.days).toHaveLength(14);
    const festDay = res.days.find((d) => d.date === '2026-11-20');
    expect(festDay?.explanation).toContain('festival lift');
    expect(festDay!.lowCars).toBeLessThan(festDay!.expectedCars);
    expect(festDay!.highCars).toBeGreaterThan(festDay!.expectedCars);
    expect(festDay!.suggestedStaff).toBeGreaterThanOrEqual(1);
  });

  it('computes MAPE across predicted vs actual pairs', () => {
    const mape = computeForecastMape([
      { predicted: 10, actual: 10 },
      { predicted: 12, actual: 10 },
    ]);
    expect(mape).toBe(10);
  });
});
