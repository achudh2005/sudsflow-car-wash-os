export interface IncentiveCalculationInput {
  carsCredited: number;
  reworkCount: number;
  targetCars: number;
  bonusPerExtraCarPaise: number;
  zeroReworkBonusPaise: number;
  reworkPenaltyPaise?: number;
}

export interface IncentiveCalculationResult {
  carsCredited: number;
  reworkCount: number;
  netCars: number;
  targetCars: number;
  extraCars: number;
  extraCarBonusPaise: number;
  qualityBonusPaise: number;
  penaltyPaise: number;
  totalIncentivePaise: number;
  targetHit: boolean;
}

export function computeIncentivePayout(
  input: IncentiveCalculationInput,
): IncentiveCalculationResult {
  const carsCredited = Math.max(0, Number(input.carsCredited.toFixed(2)));
  const reworkCount = Math.max(0, Math.floor(input.reworkCount));
  const targetCars = Math.max(1, Math.floor(input.targetCars));
  const netCars = Math.max(0, Number((carsCredited - reworkCount).toFixed(2)));
  const targetHit = netCars >= targetCars;
  const extraCars = Math.max(0, Math.floor(netCars - targetCars));
  const extraCarBonusPaise = extraCars * Math.max(0, input.bonusPerExtraCarPaise);
  const qualityBonusPaise =
    targetHit && reworkCount === 0 ? Math.max(0, input.zeroReworkBonusPaise) : 0;
  const penaltyPaise = reworkCount * Math.max(0, input.reworkPenaltyPaise ?? 0);
  const totalIncentivePaise = Math.max(0, extraCarBonusPaise + qualityBonusPaise - penaltyPaise);

  return {
    carsCredited,
    reworkCount,
    netCars,
    targetCars,
    extraCars,
    extraCarBonusPaise,
    qualityBonusPaise,
    penaltyPaise,
    totalIncentivePaise,
    targetHit,
  };
}
