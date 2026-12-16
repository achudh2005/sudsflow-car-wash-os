import type { VehicleCategory } from '../constants/orders.js';

// Feature 21: AI Paint & Scratch Severity Analyzer
export function analyzePaintCondition(input: {
  paintType: 'standard' | 'matte' | 'ceramic_coated' | 'wrapped' | 'vintage';
  daysSinceLastWash: number;
  parkedOutdoors: boolean;
  monsoonSeason?: boolean;
}) {
  let riskScore = 15;
  if (input.daysSinceLastWash > 30) riskScore += 30;
  else if (input.daysSinceLastWash > 14) riskScore += 15;
  if (input.parkedOutdoors) riskScore += 25;
  if (input.monsoonSeason) riskScore += 15;
  if (input.paintType === 'matte' || input.paintType === 'vintage') riskScore += 10;
  if (input.paintType === 'ceramic_coated') riskScore -= 15;

  const clamped = Math.max(5, Math.min(98, riskScore));
  const severity = clamped >= 70 ? 'high' : clamped >= 40 ? 'moderate' : 'low';
  const recommendation =
    input.paintType === 'matte'
      ? 'pH-Neutral Matte Snow Foam + Zero-Wax Sealant'
      : severity === 'high'
        ? 'Clay Bar Decontamination + Ceramic Spray Shield'
        : severity === 'moderate'
          ? 'Snow Foam + Carnauba Gloss Wax'
          : 'Express Maintenance Foam Wash';

  return { riskScore: clamped, severity, recommendation };
}

// Feature 23: Voice-First Check-In & Hands-Free Command Parser
export function parseVoiceWashCommand(transcript: string): {
  intent: 'start_wash' | 'ready_pickup' | 'call_next' | 'plate_lookup' | 'unknown';
  plateCandidate?: string;
} {
  const clean = transcript.trim().toLowerCase();
  if (clean.includes('start wash') || clean.includes('begin wash')) {
    return { intent: 'start_wash' };
  }
  if (clean.includes('ready for pickup') || clean.includes('mark ready')) {
    return { intent: 'ready_pickup' };
  }
  if (clean.includes('call next') || clean.includes('next car')) {
    return { intent: 'call_next' };
  }
  const plateMatch = transcript.toUpperCase().match(/[A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{3,4}/);
  if (plateMatch) {
    return { intent: 'plate_lookup', plateCandidate: plateMatch[0].replace(/\s+/g, '') };
  }
  return { intent: 'unknown' };
}

// Feature 28: Real-Data Eco & Water Savings Calculator (never fabricates unrecorded claims)
export function computeEcoSavings(input: {
  studioLitresUsed: number | null;
  homeHoseBaselineLitres?: number;
}) {
  if (input.studioLitresUsed === null || input.studioLitresUsed <= 0) {
    return { available: false, litresSaved: 0, label: 'Insufficient meter data' };
  }
  const baseline = input.homeHoseBaselineLitres ?? 260;
  const saved = Math.max(0, Math.round(baseline - input.studioLitresUsed));
  return {
    available: true,
    litresSaved: saved,
    label: `Used ~${Math.round(input.studioLitresUsed)}L (saved ~${saved}L vs ${baseline}L home hose)`,
  };
}

// Feature 29: Multi-Language Customer Dictionary (EN / ML / HI / TA)
export type CustomerLang = 'en' | 'ml' | 'hi' | 'ta';
export const CUSTOMER_TRANSLATIONS: Record<
  CustomerLang,
  { title: string; liveProgress: string; readyTitle: string; callStudio: string; tipCrew: string }
> = {
  en: {
    title: 'Live Wash Status',
    liveProgress: 'Wash Progress',
    readyTitle: 'Your car is gleaming & ready!',
    callStudio: 'Call Studio',
    tipCrew: 'Tip the Wash Crew',
  },
  ml: {
    title: 'തത്സമയ വാഷ് സ്റ്റാറ്റസ്',
    liveProgress: 'വാഷ് പുരോഗതി',
    readyTitle: 'നിങ്ങളുടെ കാർ തയ്യാറാണ്!',
    callStudio: 'സ്റ്റുഡിയോയിലേക്ക് വിളിക്കുക',
    tipCrew: 'ക്രൂവിന് ടിപ്പ് നൽകുക',
  },
  hi: {
    title: 'लाइव वॉश स्टेटस',
    liveProgress: 'वॉश प्रगति',
    readyTitle: 'आपकी कार चमक रही है और तैयार है!',
    callStudio: 'स्टूडियो को कॉल करें',
    tipCrew: 'वॉश क्रू को टिप दें',
  },
  ta: {
    title: 'நேரலை கார் வாஷ் நிலை',
    liveProgress: 'வாஷ் முன்னேற்றம்',
    readyTitle: 'உங்கள் கார் பளபளப்பாக தயாராக உள்ளது!',
    callStudio: 'ஸ்டுடியோவை அழைக்கவும்',
    tipCrew: 'குழுவுக்கு டிப்ஸ் வழங்கவும்',
  },
};

// Feature 34: Interactive Gloss & Cleanliness Delta
export function computeGlossDelta(beforeScore: number, afterScore: number) {
  const b = Math.max(0, Math.min(100, beforeScore));
  const a = Math.max(b, Math.min(100, afterScore));
  return { beforeScore: b, afterScore: a, improvementPct: a - b };
}

// Feature 37: Automated Chemical Dilution & Dosing Calculator
export function computeChemicalDosage(input: {
  category: VehicleCategory;
  dirtLevel: 'light' | 'medium' | 'heavy';
}) {
  const baseFactor: Record<VehicleCategory, number> = {
    two_wheeler: 0.4,
    hatchback: 1.0,
    sedan: 1.15,
    suv: 1.35,
    muv: 1.45,
    pickup: 1.5,
  };
  const dirtFactor = input.dirtLevel === 'heavy' ? 1.4 : input.dirtLevel === 'medium' ? 1.15 : 1.0;
  const factor = (baseFactor[input.category] ?? 1.0) * dirtFactor;
  return {
    snowFoamMl: Math.round(60 * factor),
    apcMl: Math.round(35 * factor),
    tyreDressingMl: Math.round(20 * factor),
    ceramicSprayMl: Math.round(25 * factor),
  };
}

// Feature 39: Staff Fatigue & Wellness Monitor
export function computeStaffWorkloadScore(washesWithoutBreak: number, hoursWorked: number) {
  const score = Math.min(100, washesWithoutBreak * 10 + Math.round(hoursWorked * 4));
  return {
    fatigueScore: score,
    needsBreak: washesWithoutBreak >= 6 || score >= 75,
    recommendation: washesWithoutBreak >= 6 ? 'Rotate to drying/QC or schedule 15m break' : 'Optimal pace',
  };
}

// Feature 45: Dynamic Bay Load Balancer
export function recommendOptimalBay(
  bays: Array<{ bayNumber: string; activeJobs: number; outOfService: boolean }>,
): string | null {
  const healthy = bays.filter((b) => !b.outOfService).sort((a, b) => a.activeJobs - b.activeJobs);
  return healthy[0]?.bayNumber ?? null;
}

// Feature 48: Live Bottleneck & Queue-Drain Simulator
export function simulateQueueDrain(input: {
  queueLength: number;
  activeBays: number;
  avgMinutesPerCar: number;
  extraStaffBoostPct?: number;
}) {
  const bays = Math.max(1, input.activeBays);
  const boost = 1 + Math.max(0, input.extraStaffBoostPct ?? 0) / 100;
  const effectiveMinsPerCar = input.avgMinutesPerCar / boost;
  const totalDrainMinutes = Math.round((input.queueLength * effectiveMinsPerCar) / bays);
  return { totalDrainMinutes, effectiveMinsPerCar: Math.round(effectiveMinsPerCar) };
}

// Feature 55: Dynamic Off-Peak / Peak Smart Pricing Multiplier
export function computeDynamicPriceMultiplier(utilisationPct: number): {
  multiplier: number;
  label: string;
} {
  if (utilisationPct < 30) return { multiplier: 0.9, label: 'Off-Peak Saver (-10%)' };
  if (utilisationPct > 85) return { multiplier: 1.1, label: 'Peak Express (+10%)' };
  return { multiplier: 1.0, label: 'Standard Rate' };
}

// Feature 59: Smart Churn Early-Warning Radar
export function computeChurnRisk(input: {
  daysSinceLastVisit: number;
  totalVisits: number;
  lastRating?: number | null;
}) {
  let score = 0;
  if (input.daysSinceLastVisit > 60) score += 50;
  else if (input.daysSinceLastVisit > 30) score += 30;
  if (input.totalVisits <= 1) score += 20;
  if (input.lastRating && input.lastRating <= 3) score += 30;
  const clamped = Math.min(100, score);
  return {
    churnScore: clamped,
    riskLevel: clamped >= 70 ? 'high' : clamped >= 40 ? 'medium' : 'low',
  };
}

// Feature 63: Interactive Package Recommender Quiz
export function recommendPackage(answers: {
  parkedOutdoors: boolean;
  daysSinceWash: number;
  hasPetsOrKids: boolean;
}): { recommendedTier: 'express' | 'foam_wax' | 'deep_detail_ceramic'; reason: string } {
  if (answers.parkedOutdoors && answers.daysSinceWash > 21) {
    return {
      recommendedTier: 'deep_detail_ceramic',
      reason: 'Outdoor parking + 3+ weeks buildup benefits most from deep decontamination & ceramic shield.',
    };
  }
  if (answers.hasPetsOrKids || answers.daysSinceWash > 10) {
    return {
      recommendedTier: 'foam_wax',
      reason: 'Full interior vacuum + exterior foam & gloss wax fits family/weekly care.',
    };
  }
  return {
    recommendedTier: 'express',
    reason: 'Light dust & recent wash — 15-min Express Pit-Stop keeps it fresh.',
  };
}
