export interface SmartEtaInput {
  historicalMinutes: number[];
  fallbackMinutes: number;
  queueLength: number;
  activeStaffCount: number;
  hourOfDayIst?: number;
  now?: Date;
}

export interface SmartEtaResult {
  expectedMinutes: number;
  minMinutes: number;
  maxMinutes: number;
  rangeLabel: string;
  estimatedReadyAt: string;
  usedHistorySampleCount: number;
  usedFallback: boolean;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/**
 * Computes learned Smart ETA from historical completed wash durations (>=20 samples),
 * falling back to package configured duration on cold start.
 */
export function computeSmartEta(input: SmartEtaInput): SmartEtaResult {
  const validHistory = input.historicalMinutes.filter((m) => Number.isFinite(m) && m > 0);
  const usedFallback = validHistory.length < 20;
  const baseMinutes = usedFallback ? input.fallbackMinutes : median(validHistory);

  const staff = Math.max(1, input.activeStaffCount);
  const queueWait = Math.round((Math.max(0, input.queueLength) * 12) / staff);
  const isPeak =
    input.hourOfDayIst !== undefined &&
    ((input.hourOfDayIst >= 10 && input.hourOfDayIst <= 13) ||
      (input.hourOfDayIst >= 16 && input.hourOfDayIst <= 19));
  const peakMultiplier = isPeak ? 1.15 : 1;

  const expectedMinutes = Math.max(10, Math.round((baseMinutes + queueWait) * peakMultiplier));
  const minMinutes = Math.max(5, Math.round(expectedMinutes * 0.85));
  const maxMinutes = Math.max(minMinutes + 5, Math.round(expectedMinutes * 1.15));

  const now = input.now ?? new Date();
  const readyDate = new Date(now.getTime() + expectedMinutes * 60_000);

  return {
    expectedMinutes,
    minMinutes,
    maxMinutes,
    rangeLabel: `about ${minMinutes} to ${maxMinutes} minutes`,
    estimatedReadyAt: readyDate.toISOString(),
    usedHistorySampleCount: validHistory.length,
    usedFallback,
  };
}

export type DelaySeverity = 'on_track' | 'amber' | 'red';

export function evaluateDelaySeverity(params: {
  promisedAt: Date | string;
  projectedAt: Date | string;
  amberMarginMinutes?: number;
  redMarginMinutes?: number;
}): { severity: DelaySeverity; delayMinutes: number } {
  const promised = new Date(params.promisedAt).getTime();
  const projected = new Date(params.projectedAt).getTime();
  const delayMinutes = Math.round((projected - promised) / 60_000);
  const amber = params.amberMarginMinutes ?? 10;
  const red = params.redMarginMinutes ?? 25;

  if (delayMinutes >= red) return { severity: 'red', delayMinutes };
  if (delayMinutes >= amber) return { severity: 'amber', delayMinutes };
  return { severity: 'on_track', delayMinutes: Math.max(0, delayMinutes) };
}
