export interface MeterDeltaInput {
  previousReading: number | null;
  currentReading: number;
  meterMax?: number;
}

export function computeMeterDelta(input: MeterDeltaInput): number {
  if (input.previousReading === null || input.previousReading === undefined) {
    return Math.max(0, input.currentReading);
  }
  if (input.currentReading >= input.previousReading) {
    return input.currentReading - input.previousReading;
  }
  // Handle meter rollover (e.g. 99990 -> 120 on a 100000-max meter)
  const rolloverMax =
    input.meterMax ?? Math.pow(10, Math.max(4, String(input.previousReading).length));
  return Math.max(0, rolloverMax - input.previousReading + input.currentReading);
}

export interface DailyUtilityInput {
  waterLitres: number;
  powerUnitsKwh: number;
  totalCostPaise: number;
  washesCount: number;
  benchmarkLitresPerWash?: number;
}

export interface DailyUtilityMetrics {
  waterLitresPerWash: number | null;
  powerUnitsPerWash: number | null;
  costPerWashPaise: number | null;
  leakSuspected: boolean;
  anomalyReason: string | null;
}

export function computeDailyUtilityMetrics(input: DailyUtilityInput): DailyUtilityMetrics {
  const benchmark = input.benchmarkLitresPerWash ?? 140;
  if (input.washesCount <= 0) {
    const leak = input.waterLitres > 500;
    return {
      waterLitresPerWash: null,
      powerUnitsPerWash: null,
      costPerWashPaise: null,
      leakSuspected: leak,
      anomalyReason: leak
        ? `${input.waterLitres}L water recorded with 0 washes (possible leak)`
        : null,
    };
  }

  const waterLitresPerWash = Math.round(input.waterLitres / input.washesCount);
  const powerUnitsPerWash = Number((input.powerUnitsKwh / input.washesCount).toFixed(2));
  const costPerWashPaise = Math.round(input.totalCostPaise / input.washesCount);
  const leakSuspected = waterLitresPerWash > benchmark * 1.5;

  return {
    waterLitresPerWash,
    powerUnitsPerWash,
    costPerWashPaise,
    leakSuspected,
    anomalyReason: leakSuspected
      ? `Usage ${waterLitresPerWash}L/wash exceeds benchmark ${benchmark}L by >50%`
      : null,
  };
}
