export interface HistoricalDayCount {
  date: string; // YYYY-MM-DD
  carsCount: number;
}

export interface ForecastDay {
  date: string;
  weekday: string;
  lowCars: number;
  expectedCars: number;
  highCars: number;
  suggestedStaff: number;
  explanation: string;
}

export interface ForecastResult {
  collectingData: boolean;
  historyDays: number;
  days: ForecastDay[];
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function computeForecastMape(
  pairs: Array<{ predicted: number; actual: number }>,
): number | null {
  const valid = pairs.filter((p) => p.actual > 0);
  if (valid.length === 0) return null;
  const sumPct = valid.reduce(
    (sum, p) => sum + Math.abs(p.actual - p.predicted) / p.actual,
    0,
  );
  return Number(((sumPct / valid.length) * 100).toFixed(1));
}

export function forecastNext14Days(
  history: HistoricalDayCount[],
  startDateStr: string,
  carsPerStaffDay = 6,
  festivalDates: Set<string> = new Set(),
): ForecastResult {
  const collectingData = history.length < 56; // < 8 weeks
  const byWeekday = new Map<number, number[]>();

  let overallSum = 0;
  for (const h of history) {
    const dt = new Date(`${h.date}T00:00:00Z`);
    const wd = dt.getUTCDay();
    const list = byWeekday.get(wd) ?? [];
    list.push(h.carsCount);
    byWeekday.set(wd, list);
    overallSum += h.carsCount;
  }

  const overallAvg = history.length > 0 ? overallSum / history.length : 8;
  const startMs = new Date(`${startDateStr}T00:00:00Z`).getTime();
  const days: ForecastDay[] = [];

  for (let i = 0; i < 14; i += 1) {
    const d = new Date(startMs + i * 24 * 3600 * 1000);
    const dateStr = d.toISOString().slice(0, 10);
    const wd = d.getUTCDay();
    const wdName = WEEKDAY_NAMES[wd]!;
    const samples = byWeekday.get(wd) ?? [];
    const wdAvg =
      samples.length > 0
        ? samples.reduce((a, b) => a + b, 0) / samples.length
        : overallAvg;

    // Smooth weekday average with overall average
    let expected = Math.round(wdAvg * 0.7 + overallAvg * 0.3);
    const isFestival = festivalDates.has(dateStr);
    if (isFestival) {
      expected = Math.round(expected * 1.35);
    }
    expected = Math.max(1, expected);

    const spread = Math.max(2, Math.round(expected * 0.2));
    const lowCars = Math.max(0, expected - spread);
    const highCars = expected + spread;
    const suggestedStaff = Math.max(1, Math.ceil(expected / Math.max(1, carsPerStaffDay)));

    const explanation = isFestival
      ? `${wdName} festival lift (+35%): ~${expected} cars expected.`
      : `${wdName}s average ${Math.round(wdAvg)} cars; plan ${suggestedStaff} staff.`;

    days.push({
      date: dateStr,
      weekday: wdName,
      lowCars,
      expectedCars: expected,
      highCars,
      suggestedStaff,
      explanation,
    });
  }

  return {
    collectingData,
    historyDays: history.length,
    days,
  };
}
