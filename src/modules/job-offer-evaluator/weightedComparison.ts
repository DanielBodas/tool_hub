import type { Concept, JobOffer } from "./types";
function readAmount(value: unknown, max = Infinity): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max
    ? value
    : null;
}

export type ScorePair = [number | null, number | null];

export interface WeightedRow {
  id: string;
  label: string;
  weight: number;
  scores: ScorePair;
}

export function asRating(value: string): number | null {
  return value.trim() === "" ? null : readAmount(Number(value), 10);
}

export function annualMoney(offer: JobOffer, concept: Concept): number | null {
  const value = readAmount(offer.values[concept.id]);
  if (value === null || (concept.unit !== "EUR_YEAR" && concept.unit !== "EUR_MONTH")) return null;
  const annual = concept.unit === "EUR_MONTH" ? value * 12 : value;
  return Number.isFinite(annual) ? annual : null;
}

export function compareMoney(values: ScorePair, higherIsBetter: boolean): ScorePair {
  const [a, b] = values;
  if (a === null || b === null) return [null, null];
  if (a === b) return [10, 10];
  const max = Math.max(a, b);
  return higherIsBetter ? [a / max * 10, b / max * 10]
    : [(1 - (a - Math.min(a, b)) / max) * 10, (1 - (b - Math.min(a, b)) / max) * 10];
}

export function summarizeWeights(rows: WeightedRow[]) {
  let totalWeight = 0;
  let comparedWeight = 0;
  let totalA = 0;
  let totalB = 0;
  for (const { weight, scores: [a, b] } of rows) {
    if (weight <= 0) continue;
    totalWeight += weight;
    if (a === null || b === null) continue;
    comparedWeight += weight;
    totalA += weight * a;
    totalB += weight * b;
  }
  const scores: ScorePair = comparedWeight
    ? [10 * totalA / comparedWeight, 10 * totalB / comparedWeight]
    : [null, null];
  return { totalWeight, comparedWeight, scores };
}

type Summary = ReturnType<typeof summarizeWeights>;

export function combineScores(money: Summary, personal: Summary, moneyShare: number) {
  const cashWeight = Math.min(100, Math.max(0, moneyShare)) / 100;
  const personalWeight = 1 - cashWeight;
  const sides: [Summary, number][] = [[money, cashWeight], [personal, personalWeight]];
  const coverage = Math.round(sides.reduce((sum, [side, weight]) =>
    sum + (side.totalWeight ? side.comparedWeight / side.totalWeight : 0) * weight * 100, 0));
  const usable = sides.every(([side, weight]) => weight === 0 || side.comparedWeight > 0);
  const values: ScorePair = usable
    ? [0, 1].map((index) => sides.reduce((sum, [side, weight]) =>
      sum + (side.scores[index] ?? 0) * weight, 0)) as ScorePair
    : [null, null];
  return { values, coverage, provisional: sides.some(([side, weight]) => weight > 0 && side.comparedWeight < side.totalWeight) };
}
