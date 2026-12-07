import {remoteDaysPerWeek,routeDistance,routeMinutes} from "./decisionMetrics.ts";
import type {
  ConceptGroup,
  Concept,
  JobOffer,
  EvaluationResult,
  ConceptGroupResult,
  ConceptPoints,
  ObjectiveSource,
} from "./types";

export type FuelSettings = Readonly<{
  consumptionL100: number;
  priceEurL: number;
}>;

// Editable estimates, not current market prices. Older workspaces had no shared values.
export const DEFAULT_FUEL_SETTINGS: FuelSettings = Object.freeze({consumptionL100:6.5,priceEurL:1.55});
export const MAX_CONSUMPTION = 100;
export const MAX_FUEL_PRICE = 20;

export function isFuelSettings(value:unknown):value is FuelSettings {
  if(!value||typeof value!=="object")return false;
  const {consumptionL100,priceEurL}=value as Partial<FuelSettings>;
  return typeof consumptionL100==="number"&&Number.isFinite(consumptionL100)&&consumptionL100>=0&&consumptionL100<=MAX_CONSUMPTION&&
    typeof priceEurL==="number"&&Number.isFinite(priceEurL)&&priceEurL>=0&&priceEurL<=MAX_FUEL_PRICE;
}

export function readFuelSettings(value:unknown):FuelSettings {
  return isFuelSettings(value)?{consumptionL100:value.consumptionL100,priceEurL:value.priceEurL}:DEFAULT_FUEL_SETTINGS;
}

export const fuelSummary=(fuel:FuelSettings)=>{
  const fmt=new Intl.NumberFormat("es-ES",{maximumFractionDigits:4});
  return `${fmt.format(fuel.consumptionL100)} L/100 km · ${fmt.format(fuel.priceEurL)} €/L`;
};

export const DEFAULT_GROUPS: ConceptGroup[] = [
  {
    id: "g_direct",
    name: "Retribución Directa",
    description: "Salario, bonus y compensaciones económicas líquidas o directas",
    color: "emerald",
  },
  {
    id: "g_flexibility",
    name: "Flexibilidad y Conciliación",
    description: "Teletrabajo, vacaciones y tiempos de desplazamiento",
    color: "indigo",
  },
  {
    id: "g_benefits",
    name: "Beneficios y Salud",
    description: "Seguros médicos, planes de pensiones y cheques beneficio",
    color: "blue",
  },
  {
    id: "g_culture",
    name: "Cultura y Futuro",
    description: "Desarrollo profesional, ambiente de equipo y proyección",
    color: "amber",
  },
];

export const DEFAULT_CONCEPTS: Concept[] = [
  {
    id: "c_salary_base",
    groupId: "g_direct",
    name: "Salario Base Bruto",
    description: "Sueldo fijo anual bruto en contrato",
    unit: "EUR_YEAR",
    type: "monetary_direct",
    weight: 10,
    isPositive: true,
  },
  {
    id: "c_bonus_annual",
    groupId: "g_direct",
    name: "Bonus / Variable Estimado",
    description: "Compensación variable anual esperada por objetivos",
    unit: "EUR_YEAR",
    type: "monetary_direct",
    weight: 8,
    isPositive: true,
  },
  {
    id: "c_meal_vouchers",
    groupId: "g_direct",
    name: "Subvención Comedor / Cheque Gourmet",
    description: "Importe mensual equivalente en tickets restaurante / tarjeta comedor",
    unit: "EUR_MONTH",
    type: "monetary_calculated",
    monetaryEquivalencePerUnit: 12, // 12 months = annual value
    weight: 6,
    isPositive: true,
  },
  {
    id: "c_telework",
    groupId: "g_flexibility",
    name: "Días de Teletrabajo / Semana",
    description: "Días semanales trabajando desde casa",
    unit: "DAYS_WEEK",
    type: "monetary_calculated",
    monetaryEquivalencePerUnit: 900, // ~900€ anuales ahorrados por día semanal en transporte y tiempo
    weight: 9,
    isPositive: true,
  },
  {
    id: "c_vacation",
    groupId: "g_flexibility",
    name: "Días de Vacaciones / Año",
    description: "Días laborables retribuidos de descanso anual",
    unit: "DAYS_YEAR",
    type: "monetary_calculated",
    monetaryEquivalencePerUnit: 160, // Valor monetario estimado por día laborable de descanso extra
    weight: 7,
    isPositive: true,
  },
  {
    id: "c_commute",
    groupId: "g_flexibility",
    name: "Desplazamiento Diario (Minutos)",
    description: "Minutos de ida y vuelta al lugar de trabajo por día presencial",
    unit: "MINUTES_DAY",
    type: "weighted_score",
    objectiveSource: "commute_time",
    weight: 6,
    isPositive: false,
  },
  {
    id: "c_health",
    groupId: "g_benefits",
    name: "Seguro Médico Privado",
    description: "Cobertura médica privada financiada por la empresa",
    unit: "BOOLEAN",
    type: "monetary_calculated",
    monetaryEquivalencePerUnit: 1200, // Valor de mercado anual de la póliza
    weight: 7,
    isPositive: true,
  },
  {
    id: "c_pension",
    groupId: "g_benefits",
    name: "Plan de Pensiones (Aportación Empresa)",
    description: "Aportación directa anual de la empresa al plan de empleo",
    unit: "EUR_YEAR",
    type: "monetary_direct",
    weight: 6,
    isPositive: true,
  },
  {
    id: "c_training",
    groupId: "g_benefits",
    name: "Presupuesto de Formación",
    description: "Fondo anual disponible para cursos, conferencias y certificaciones",
    unit: "EUR_YEAR",
    type: "monetary_direct",
    weight: 5,
    isPositive: true,
  },
  {
    id: "c_growth",
    groupId: "g_culture",
    name: "Proyección y Plan de Carrera",
    description: "Oportunidades reales de ascenso y aprendizaje técnico (0 al 10)",
    unit: "SCORE_10",
    type: "weighted_score",
    weight: 9,
    isPositive: true,
  },
  {
    id: "c_environment",
    groupId: "g_culture",
    name: "Ambiente de Trabajo y Estabilidad",
    description: "Cultura de empresa, relaciones con equipo y solidez (0 al 10)",
    unit: "SCORE_10",
    type: "weighted_score",
    weight: 8,
    isPositive: true,
  },
];

export const DEFAULT_OFFERS: JobOffer[] = [
  {
    id: "puesto_actual",
    title: "Senior Developer",
    company: "Empresa Actual S.L.",
    location: "Madrid",
    workModality: "hibrido",
    officeDaysPerWeek: 3,
    isCurrent: true,
    status: "current",
    notes: "Mi posición actual. Conozco el equipo y los procesos.",
    commuteKmOneWay: 25,
    values: {
      c_salary_base: 45000,
      c_bonus_annual: 3000,
      c_meal_vouchers: 0,
      c_telework: 2,
      c_vacation: 23,
      c_commute: 50,
      c_health: false,
      c_pension: 0,
      c_training: 500,
      c_growth: 6,
      c_environment: 7,
    },
  },
  {
    id: "oferta_tech_corp",
    title: "Lead Software Engineer",
    company: "Global Tech Solutions",
    location: "Madrid",
    workModality: "remoto",
    officeDaysPerWeek: 0,
    isCurrent: false,
    status: "received",
    notes: "Oferta formal recibida. 100% en remoto, excelente paquete de beneficios.",
    commuteKmOneWay: 0,
    values: {
      c_salary_base: 58000,
      c_bonus_annual: 6000,
      c_meal_vouchers: 220,
      c_telework: 5,
      c_vacation: 26,
      c_commute: 0,
      c_health: true,
      c_pension: 1500,
      c_training: 2000,
      c_growth: 8,
      c_environment: 8,
    },
  },
  {
    id: "oferta_fintech",
    title: "Senior Systems Architect",
    company: "Fintech Innovators",
    location: "Madrid",
    workModality: "hibrido",
    officeDaysPerWeek: 3,
    isCurrent: false,
    status: "negotiating",
    notes: "Segunda ronda finalizada. Salario base más alto, requiere presencia física.",
    commuteKmOneWay: 18,
    values: {
      c_salary_base: 64000,
      c_bonus_annual: 8000,
      c_meal_vouchers: 180,
      c_telework: 2,
      c_vacation: 24,
      c_commute: 35,
      c_health: true,
      c_pension: 2000,
      c_training: 1000,
      c_growth: 9,
      c_environment: 6,
    },
  },
];

export function conceptSource(c:Concept):ObjectiveSource {
  if(c.objectiveSource&&c.objectiveSource!=="value")return c.objectiveSource;
  return c.id==="c_commute"&&c.unit==="MINUTES_DAY"?"commute_time":"value";
}
export const routeSourceUnit={commute_time:"MINUTES_DAY",commute_distance:"KM",fuel:"EUR_YEAR"} as const;

/** A single input block feeds all route concepts, wherever their groups are. */
export function offerInputOwners(orderedConcepts:Concept[]){
  const telework=orderedConcepts.find(c=>c.id==="c_telework")?.id;
  const car=orderedConcepts.find(c=>c.id==="c_commute")?.id
    ??orderedConcepts.find(c=>conceptSource(c)!=="value"&&c.scoreMode!=="personal")?.id;
  return {work:telework??car,car};
}

export function annualFuelCost(offer: JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS): number | undefined {

  const presencialDaysPerWeek=5-(remoteDaysPerWeek(offer)??0);
  if (presencialDaysPerWeek <= 0) return 0;
  const kmOneWay=routeDistance(offer);
  if(kmOneWay===null)return undefined;

  const workingWeeksPerYear =
    typeof offer.annualWorkDays === "number" && offer.annualWorkDays > 0 && offer.annualWorkDays <= 366
      ? offer.annualWorkDays / 5
      : 44; // Default estimate: 220 working days
  const presencialDaysPerYear = presencialDaysPerWeek * workingWeeksPerYear;

  const kmPerYear = presencialDaysPerYear * (kmOneWay * 2);
  return Math.round((kmPerYear / 100) * fuel.consumptionL100 * fuel.priceEurL);
}

export function calculateCommuteAnnualExpense(offer:JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS):number {
  return annualFuelCost(offer,fuel)??0;
}

export function calculateConceptMonetaryValue(
  concept: Concept,
  rawValue: number | boolean | undefined
): number {
  if (rawValue === undefined || rawValue === null) return 0;

  if (concept.type === "monetary_direct") {
    return typeof rawValue === "number" ? rawValue * (concept.unit === "EUR_MONTH" ? 12 : 1) : 0;
  }

  if (concept.type === "monetary_calculated") {
    const multiplier = concept.monetaryEquivalencePerUnit ?? 1;
    if (concept.unit === "BOOLEAN") {
      return rawValue === true || rawValue === 1 ? multiplier : 0;
    }
    const numeric = typeof rawValue === "number" ? rawValue : 0;
    return numeric * multiplier;
  }

  // Weighted score has no direct monetary addition (monetary = 0, computed in score)
  return 0;
}

export function calculateConceptNormalizedScore(
  concept: Concept,
  rawValue: number | boolean | undefined
): number {
  if (rawValue === undefined || rawValue === null) return 0;

  let val = 0;
  if (typeof rawValue === "boolean") {
    val = rawValue ? 10 : 0;
  } else {
    val = Number(rawValue);
  }

  // Normalize based on unit
  let score = 0;
  switch (concept.unit) {
    case "SCORE_10":
      score = Math.min(10, Math.max(0, val));
      break;
    case "BOOLEAN":
      score = val ? 10 : 0;
      break;
    case "DAYS_WEEK":
      score = Math.min(10, (val / 5) * 10);
      break;
    case "DAYS_YEAR":
      // Baseline 22 days -> 5 pts, 30 days -> 10 pts
      score = Math.min(10, Math.max(0, ((val - 20) / 10) * 10));
      break;
    case "MINUTES_DAY":
      // Normalize in ascending order; isPositive controls direction below.
      score = Math.min(10, Math.max(0, (val / 60) * 10));
      break;
    case "EUR_YEAR":
    case "EUR_MONTH":
    default:
      // Monetanized scores use value scaling relative to 50k baseline
      const annualApprox =
        concept.unit === "EUR_MONTH" ? val * 12 : val;
      score = Math.min(10, Math.max(0, (annualApprox / 70000) * 10));
      break;
  }

  if (!concept.isPositive) {
    score = 10 - score;
  }

  return score;
}

export function scoreScale(concept: Concept): [number, number] {
  const source=conceptSource(concept);
  const scale: [number, number] = source==="fuel" ? [3000,0]
    : source==="commute_time" ? [concept.id==="c_commute"?90:120,0]
    : source==="commute_distance" ? [60,0]
    : concept.id === "c_salary_base" ? [40000, 85000]
    : concept.unit === "EUR_MONTH" ? [0, 300]
    : concept.unit === "EUR_YEAR" ? [0, 10000]
    : concept.unit === "DAYS_YEAR" ? [20, 30]
    : concept.unit === "DAYS_WEEK" ? [0, 5]
    : concept.unit === "MINUTES_DAY" ? [0, 90]
    : concept.unit === "BOOLEAN" ? [0, 1]
    : [0, 10];
  if (source==="value" && !concept.isPositive) scale.reverse();
  return [concept.scoreZero ?? scale[0], concept.scoreTen ?? scale[1]];
}

export function objectiveValue(concept: Concept, offer: JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS): number | boolean | undefined {
  const source=conceptSource(concept);
  if(source==="fuel")return annualFuelCost(offer,fuel);
  if(source==="commute_time")return routeMinutes(offer)??undefined;
  if(source==="commute_distance")return routeDistance(offer)??undefined;
  if(concept.id==="c_telework")return remoteDaysPerWeek(offer)??undefined;
  return offer.values[concept.id];
}

export function conceptScore(concept: Concept, offer: JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS): number | null {
  const mode = concept.scoreMode ?? "objective";
  const personal = offer.personalScores?.[concept.id];
  const opinion = typeof personal === "number" && Number.isFinite(personal) && personal >= 0 && personal <= 10 ? personal : null;
  if (mode === "personal") return opinion;
  const raw = objectiveValue(concept, offer,fuel);
  const x = typeof raw === "boolean" ? Number(raw) : raw;
  const [zero, ten] = scoreScale(concept);
  const objective = typeof x === "number" && Number.isFinite(x) && zero !== ten
    ? Math.max(0, Math.min(10, (x-zero)/(ten-zero)*10)) : null;
  if (mode === "objective") return objective;
  const weight = Math.max(0, Math.min(100, concept.personalWeight ?? 50)) / 100;
  if ((weight < 1 && objective === null) || (weight > 0 && opinion === null)) return null;
  return (objective ?? 0)*(1-weight)+(opinion ?? 0)*weight;
}

const roundPoints = (x:number) => Math.round((x + Number.EPSILON) * 10) / 10;
const safeWeight = (x:number|undefined,fallback:number) => typeof x === "number" && Number.isFinite(x) ? Math.max(0,x) : fallback;

export function extraLimit(c:Concept):number {
  return Math.min(20,safeWeight(c.bonusPoints,3));
}

export function templateWeights(concepts: Concept[], groups: ConceptGroup[]) {
  const limits = groups.map(group=>{
    const conceptsHere=concepts.filter(c=>c.groupId===group.id);
    const innerTotal=conceptsHere.reduce((sum,c)=>sum+(c.optional?0:safeWeight(c.weight,0)),0);
    return {group,concepts:conceptsHere,innerTotal,relative:innerTotal>0?safeWeight(group.weight,1):0};
  });
  const total=limits.reduce((sum,g)=>sum+g.relative,0);
  return limits.map(g=>{
    const baseMax=total?g.relative/total*100:0;
    return {...g,baseMax,criteria:g.concepts.map(c=>({
      concept:c,maxPoints:c.optional?extraLimit(c):g.innerTotal?baseMax*safeWeight(c.weight,0)/g.innerTotal:0,
    }))};
  });
}

export function evaluateJobOffers(offers: JobOffer[], concepts: Concept[], groups: ConceptGroup[],fuel:FuelSettings=DEFAULT_FUEL_SETTINGS): EvaluationResult[] {
  const currentOffer = offers.find(o => o.isCurrent) ?? offers[0];
  const weights=templateWeights(concepts,groups);
  const raw = offers.map(offer => {
    let money=0,missingRequired=0,missingOptional=0,base=0,extra=0,basePresent=0;
    const cost=calculateCommuteAnnualExpense(offer,fuel);
    const groupResults:ConceptGroupResult[]=weights.map(({group,criteria,baseMax})=>{
      let groupMoney=0,groupBase=0,groupExtra=0,recorded=0;
      const contributions=criteria.map(({concept:c,maxPoints}):ConceptPoints=>{
        if(conceptSource(c)==="value"&&c.scoreMode!=="personal")groupMoney+=calculateConceptMonetaryValue(c,objectiveValue(c,offer,fuel));
        const score10=conceptScore(c,offer,fuel);
        let points:number|null=maxPoints===0?0:score10===null?null:score10/10*maxPoints;
        if(c.optional){
          if(score10===null&&maxPoints>0)missingOptional++;
          points=points??0;
          groupExtra+=points;
        }else if(maxPoints>0){
          if(points===null)missingRequired++;
          else {groupBase+=points;recorded++;basePresent++;}
        }
        return {conceptId:c.id,isExtra:!!c.optional,score10,maxPoints,points};
      });
      if(group.id==="g_flexibility")groupMoney-=cost;
      money+=groupMoney;base+=groupBase;extra+=groupExtra;
      return {groupId:group.id,groupName:group.name,color:group.color,totalMonetaryValue:groupMoney,
        score100:recorded&&baseMax?roundPoints(groupBase/baseMax*100):null,
        basePoints:groupBase,baseMax,extraPoints:groupExtra,criteria:contributions};
    });
    if(!groups.some(g=>g.id==="g_flexibility"))money-=cost;
    const compositeScore=basePresent?roundPoints(base):null,extraPoints=roundPoints(extra);
    return {offerId:offer.id,offerTitle:offer.title,company:offer.company,isCurrent:offer.isCurrent,status:offer.status,
      totalMonetaryValue:money,compositeScore,extraPoints,finalScore:compositeScore===null?null:roundPoints(compositeScore+extraPoints),
      missingOptional,missingRequired,groupResults};
  });
  const current=raw.find(o=>o.offerId===currentOffer?.id);
  const sorted=[...raw].sort((a,b)=>Number(a.finalScore===null||a.missingRequired>0)-Number(b.finalScore===null||b.missingRequired>0)||(b.finalScore??-1)-(a.finalScore??-1));
  let last:number|null=null,rank=0;
  return sorted.map((o,i)=>{
    const eligible=o.finalScore!==null&&!o.missingRequired;
    if(eligible&&(rank===0||o.finalScore!==last)){last=o.finalScore;rank=i+1;}
    const dm=o.totalMonetaryValue-(current?.totalMonetaryValue??0);
    return {...o,rank:eligible?rank:null,deltaMonetaryVsCurrent:dm,deltaPercentVsCurrent:current&&current.totalMonetaryValue>0?Math.round(dm/current.totalMonetaryValue*100):0,
      deltaScoreVsCurrent:eligible&&current&&!current.missingRequired&&current.finalScore!==null&&o.finalScore!==null?roundPoints(o.finalScore-current.finalScore):null};
  });
}
