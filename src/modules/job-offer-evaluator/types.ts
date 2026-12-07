export type CalculationType = "monetary_direct" | "weighted_score" | "monetary_calculated";

export type UnitType =
  | "EUR_YEAR"       // €/año
  | "EUR_MONTH"      // €/mes
  | "DAYS_YEAR"      // días/año
  | "DAYS_WEEK"      // días/semana
  | "SCORE_10"       // Puntuación 1-10
  | "BOOLEAN"        // Sí / No
  | "CUSTOM"
  | "MINUTES_DAY"    // minutos/día
  | "KM";             // kilómetros

export interface ConceptGroup {
  id: string;
  name: string;
  description: string;
  color: string;
  weight?: number;
  weightLocked?: boolean;
}

export type ScoreMode = "objective" | "personal" | "both";

export type ObjectiveSource = "value" | "fuel" | "commute_time" | "commute_distance";

export interface Concept {
  id: string;
  groupId: string;
  name: string;
  description: string;
  unit: UnitType;
  type: CalculationType;
  weight: number; // 1 to 10 (Importance weight)
  isPositive: boolean; // true if higher is better, false if lower is better
  optional?: boolean; // Extra points, excluded from the base denominator
  bonusPoints?: number;
  scoreMode?: ScoreMode;
  objectiveSource?: ObjectiveSource;
  customUnit?: string;
  scoreZero?: number;
  scoreTen?: number;
  personalWeight?: number;
  monetaryEquivalencePerUnit?: number; // annual monetary equivalency multiplier
}

export type OfferStatus =
  | "current"       // Puesto Actual
  | "received"      // Oferta Recibida
  | "negotiating"   // En Negociación
  | "interviewing"  // En Proceso
  | "accepted"      // Oferta Aceptada
  | "discarded";    // Descartada

export type WorkModality = "presencial" | "hibrido" | "remoto";

export interface JobOffer {
  id: string;
  title: string;
  company: string;
  location: string;                       // City / Location
  workModality?: WorkModality;            // Structured Modality
  officeDaysPerWeek?: number;             // On-site days (0 for remote, 5 for office, 1-4 for hybrid)
  isCurrent: boolean;
  status: OfferStatus;
  notes?: string;
  values: Record<string, number | boolean>;
  personalScores?: Record<string, number>;
  conceptNotes?: Record<string, string>; // Justification / notes per concept value
  annualWorkHours?: number;              // Contractual working time, not including travel
  annualWorkDays?: number;               // Actual working days excluding leave and holidays
  commuteMinutesRoundTrip?: number;      // Total travel minutes on an on-site day
  commuteKmOneWay?: number;               // Distance in km (one-way)
  commuteFuelL100?: number;              // Legacy: shared fuel settings now drive calculations
  fuelPriceEurL?: number;                // Legacy: shared fuel settings now drive calculations
  createdAt?: string;
  updatedAt?: string;
}

export interface ConceptPoints {
  conceptId: string;
  isExtra: boolean;
  score10: number | null;
  maxPoints: number;
  points: number | null;
}

export interface ConceptGroupResult {
  groupId: string;
  groupName: string;
  color: string;
  totalMonetaryValue: number;
  score100: number | null;
  basePoints: number;
  baseMax: number;
  extraPoints: number;
  criteria: ConceptPoints[];
}

export interface EvaluationResult {
  offerId: string;
  offerTitle: string;
  company: string;
  isCurrent: boolean;
  status: OfferStatus;
  totalMonetaryValue: number;
  compositeScore: number | null; // Base points out of 100
  extraPoints: number;
  finalScore: number | null;
  missingRequired: number;
  missingOptional: number;
  deltaMonetaryVsCurrent: number;
  deltaPercentVsCurrent: number;
  deltaScoreVsCurrent: number | null;
  groupResults: ConceptGroupResult[];
  rank: number | null;
}
