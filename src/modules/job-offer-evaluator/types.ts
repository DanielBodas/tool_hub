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
  | "HOURS_WEEK"     // horas/semana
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

export type ObjectiveSource = "value" | "fuel" | "commute_time" | "commute_week" | "commute_distance";

export type ScoreFunction = "linear" | "curve" | "steps";
export type ScorePoint = {value:number; score:number};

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
  scoreFunction?: ScoreFunction;
  scorePoints?: ScorePoint[];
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
  | "discarded"     // Descartada (legacy)
  | "saved"
  | "applied"
  | "contacted"
  | "hr_interview"
  | "technical_interview"
  | "final_interview"
  | "hr_offer"
  | "rejected"
  | "cancelled"
  | "withdrawn";

export type SalaryRange = {min?:number;max?:number};
export type FixedSalaryRange = {min:number;max:number};
export type ApplicationEvent = {status:OfferStatus;date:string;note?:string};
export type JobApplication = {
  sourceUrl?:string;
  description?:string;
  advertisedSalary?:SalaryRange;
  targetSalary?:SalaryRange;
  history?:ApplicationEvent[];
};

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
  application?: JobApplication;
  notes?: string;
  values: Record<string, number | boolean>;
  fixedSalaryRange?: FixedSalaryRange;   // Annual gross advertised range; values.c_salary_base holds its lower endpoint in the configured unit.
  annualBonusPercent?: number | null;      // Absent: amount in values; null: percentage selected, not yet supplied
  personalScores?: Record<string, number>;
  conceptNotes?: Record<string, string>; // Justification / notes per concept value
  annualWorkHours?: number;              // Contractual working time, not including travel
  workHoursPerDay?: number;              // Assumption for a missing calendar field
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
  // A mixed criterion may have known points even before its full score is available.
  knownPoints?: number;
  pendingWeight?: number;
}

export interface ConceptGroupResult {
  groupId: string;
  groupName: string;
  basePoints: number;
  baseMax: number;
  extraPoints: number;
  criteria: ConceptPoints[];
}

export interface EvaluationResult {
  offerId: string;
  totalMonetaryValue: number;
  compositeScore: number | null;
  extraPoints: number;
  finalScore: number | null;
  missingOptional: number;
  missingRequired: number;
  groupResults: ConceptGroupResult[];
}
