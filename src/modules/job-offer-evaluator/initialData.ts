import {workCalendar} from "./workCalendar.ts";
import {DEFAULT_MEAL_SAVING,isMealBenefit,mealBenefit,mealKind} from "./offerBenefits.ts";
import {percentBonusForConcept, isMonetaryBonus} from "./bonusAmount.ts";
import {remoteDaysPerWeek,routeDistance,routeHoursPerWeek,routeMinutes} from "./decisionMetrics.ts";
import {isScoreFunction, scoreAt, validScorePoints} from "./scoreCurves.ts";
import type {
  ConceptGroup,
  Concept,
  JobOffer,
  EvaluationResult,
  ConceptGroupResult,
  ConceptPoints,
  ObjectiveSource,
  UnitType,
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
    optional: true,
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
    optional: true,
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
    type: "weighted_score",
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
    name: "Trayecto al trabajo",
    description: "",
    unit: "MINUTES_DAY",
    type: "weighted_score",
    objectiveSource: "commute_time",
    scoreMode: "both",
    weight: 6,
    isPositive: false,
  },
  {
    id: "c_health",
    optional: true,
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
    optional: true,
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
    optional: true,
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

const oldCommuteName=/^desplazamiento diario\s*\(minutos\)$/i;
const oldCommuteHelp=/^minutos de ida y vuelta al lugar de trabajo por d[íi]a presencial[.]?$/i;
const matchesOldCommute=(name:unknown)=>typeof name==="string"&&oldCommuteName.test(name.trim());
const validUnits=new Set<UnitType>(["EUR_YEAR","EUR_MONTH","DAYS_YEAR","DAYS_WEEK","SCORE_10","BOOLEAN","CUSTOM","MINUTES_DAY","HOURS_WEEK","KM"]);

export function conceptSource(c:Concept):ObjectiveSource {
  if(c.id==="c_telework")return "value";
  const source=c.objectiveSource;
  if(source==="fuel"||source==="commute_time"||source==="commute_week"||source==="commute_distance")return source;
  return c.id==="c_commute"||matchesOldCommute(c.name)?"commute_time":"value";
}
export const routeSourceUnit={commute_time:"MINUTES_DAY",commute_week:"HOURS_WEEK",commute_distance:"KM",fuel:"EUR_YEAR"} as const;

/** Keep saved ids, weights, notes and anchors; upgrade only deprecated form metadata. */
export function normalizeOfferConcept(concept:Concept):Concept {
  const source=conceptSource(concept);
  const route=concept.id==="c_commute"||matchesOldCommute(concept.name);
  const alias=route?"Trayecto al trabajo":source==="fuel"?"Coste de combustible":source==="commute_distance"?"Distancia de ida":"Trayecto al trabajo";
  const description=typeof concept.description==="string"?concept.description:"";
  const telework=concept.id==="c_telework";
  const oldTeleworkEstimate=telework&&concept.monetaryEquivalencePerUnit===900;
  return {
    ...concept,
    name:matchesOldCommute(concept.name)||(route&&/^tiempo de trayecto$/i.test(concept.name?.trim()))?alias:concept.name||"Concepto sin nombre",
    description:source!=="value"&&oldCommuteHelp.test(description.trim())?"":description,
    objectiveSource:source,
    scoreFunction:isScoreFunction(concept.scoreFunction)?concept.scoreFunction:undefined,
    scorePoints:validScorePoints(concept.scorePoints,...(telework?[0,5] as const:[] as const))?concept.scorePoints:undefined,
    scoreMode:concept.scoreMode==="personal"||concept.scoreMode==="both"?concept.scoreMode:"objective",
    unit:telework?"DAYS_WEEK":source!=="value"?routeSourceUnit[source]:validUnits.has(concept.unit)?concept.unit:"CUSTOM",
    type:source!=="value"||oldTeleworkEstimate?"weighted_score":concept.type,
    monetaryEquivalencePerUnit:oldTeleworkEstimate?undefined:concept.monetaryEquivalencePerUnit,
    customUnit:typeof concept.customUnit==="string"?concept.customUnit.trim()||undefined:undefined,
  };
}

/** A single input block feeds all route concepts, wherever their groups are. */
export function offerInputOwners(orderedConcepts:Concept[]){
  const telework=orderedConcepts.find(c=>c.id==="c_telework")?.id;
  const car=orderedConcepts.find(c=>c.id==="c_commute")?.id
    ??orderedConcepts.find(c=>conceptSource(c)!=="value"&&c.scoreMode!=="personal")?.id;
  return {work:telework??car,car};
}

export function annualFuelCost(offer: JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS): number | undefined {

  const remote=remoteDaysPerWeek(offer);
  if(remote===null)return undefined;
  const presencialDaysPerWeek=5-remote;
  if (presencialDaysPerWeek <= 0) return 0;
  const kmOneWay=routeDistance(offer);
  if(kmOneWay===null)return undefined;

  const workingWeeksPerYear = (workCalendar(offer).days??220)/5;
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
  if(concept.id==="c_telework"&&concept.monetaryEquivalencePerUnit===900)return 0;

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

export function scoreScale(concept: Concept): [number, number] {
  const source=conceptSource(concept);
  const scale: [number, number] = source==="fuel" ? [3000,0]
    : source==="commute_time" ? [concept.id==="c_commute"?90:120,0]
    : source==="commute_week" ? [8,0]
    : source==="commute_distance" ? [60,0]
    : concept.id === "c_salary_base" && concept.unit==="EUR_YEAR" ? [40000, 85000]
    : concept.id === "c_salary_base" && concept.unit==="EUR_MONTH" ? [40000/12, 85000/12]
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

export function objectiveValue(concept: Concept, offer: JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS,concepts?:Concept[],mealSaving=DEFAULT_MEAL_SAVING): number | boolean | undefined {
  const source=conceptSource(concept);
  if(source==="fuel")return annualFuelCost(offer,fuel);
  if(source==="commute_time")return routeMinutes(offer)??undefined;
  if(source==="commute_week")return routeHoursPerWeek(offer)??undefined;
  if(source==="commute_distance")return routeDistance(offer)??undefined;
  if(concept.id==="c_telework")return remoteDaysPerWeek(offer)??undefined;
  if(isMonetaryBonus(concept)&&offer.annualBonusPercent!==undefined)return percentBonusForConcept(offer,concept,concepts);
  if(isMealBenefit(concept)&&mealKind(offer.values)!==null){
    const annual=mealBenefit(offer,concept,mealSaving).annual;
    return annual===null?undefined:concept.unit==="EUR_MONTH"?annual/12:annual;
  }
  return offer.values[concept.id];
}

export function personalOpinion(concept:Concept,offer:JobOffer):number|null {
  if(concept.id==="c_commute"&&remoteDaysPerWeek(offer)===5)return 10;
  const personal=offer.personalScores?.[concept.id];
  return typeof personal==="number"&&Number.isFinite(personal)&&personal>=0&&personal<=10?personal:null;
}

// Keep the objective and personal shares distinct so a partially entered
// criterion never loses its confirmed contribution in a salary projection.
export type ConceptScorePart={weight:number;score:number|null};
export function conceptScoreParts(concept: Concept, offer: JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS,concepts?:Concept[],mealSaving=DEFAULT_MEAL_SAVING): ConceptScorePart[] {
  const mode = concept.scoreMode ?? "objective";
  const opinion = personalOpinion(concept,offer);
  if (mode === "personal") return [{weight:1,score:opinion}];
  const raw = objectiveValue(concept, offer,fuel,concepts,mealSaving);
  const x = typeof raw === "boolean" ? Number(raw) : raw;
  const [zero, ten] = scoreScale(concept);
  const fit=concept.scoreFunction;
  const curved=(fit==="curve"||fit==="steps")&&!(conceptSource(concept)==="value"&&concept.unit==="BOOLEAN");
  const objective=typeof x!=="number"||!Number.isFinite(x)?null
    :curved?(validScorePoints(concept.scorePoints,...(concept.id==="c_telework"?[0,5] as const:[] as const))?scoreAt(x,concept.scorePoints,fit):null)
    :Number.isFinite(zero)&&Number.isFinite(ten)&&zero!==ten?Math.max(0,Math.min(10,(x-zero)/(ten-zero)*10)):null;
  if (mode === "objective") return [{weight:1,score:objective}];
  const weight = Math.max(0, Math.min(100, concept.personalWeight ?? 50)) / 100;
  return [{weight:1-weight,score:objective},{weight,score:opinion}].filter(p=>p.weight>0);
}

export function conceptScore(concept: Concept, offer: JobOffer,fuel:FuelSettings=DEFAULT_FUEL_SETTINGS,concepts?:Concept[],mealSaving=DEFAULT_MEAL_SAVING): number | null {
  const parts=conceptScoreParts(concept,offer,fuel,concepts,mealSaving);
  return parts.some(p=>p.score===null)?null:parts.reduce((sum,p)=>sum+(p.score??0)*p.weight,0);
}

const roundPoints = (x:number) => Math.round((x + Number.EPSILON) * 10) / 10;
const safeWeight = (x:number|undefined,fallback:number) => typeof x === "number" && Number.isFinite(x) ? Math.max(0,x) : fallback;

function extraLimit(c:Concept):number {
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

export function evaluateJobOffers(offers: JobOffer[], concepts: Concept[], groups: ConceptGroup[],fuel:FuelSettings=DEFAULT_FUEL_SETTINGS,mealSaving=DEFAULT_MEAL_SAVING): EvaluationResult[] {
  const weights=templateWeights(concepts,groups);
  const raw = offers.map(offer => {
    let money=0,missingRequired=0,missingOptional=0,base=0,extra=0,basePresent=0;
    const cost=calculateCommuteAnnualExpense(offer,fuel);
    const groupResults:ConceptGroupResult[]=weights.map(({group,criteria,baseMax})=>{
      let groupMoney=0,groupBase=0,groupExtra=0;
      const contributions=criteria.map(({concept:c,maxPoints}):ConceptPoints=>{
        if(conceptSource(c)==="value"&&c.scoreMode!=="personal")groupMoney+=calculateConceptMonetaryValue(c,objectiveValue(c,offer,fuel,concepts,mealSaving));
        const parts=conceptScoreParts(c,offer,fuel,concepts,mealSaving);
        const score10=parts.some(p=>p.score===null)?null:parts.reduce((sum,p)=>sum+(p.score??0)*p.weight,0);
        const partial=score10===null&&maxPoints>0&&parts.some(p=>p.score!==null)?{
          knownPoints:parts.reduce((sum,p)=>sum+(p.score??0)*p.weight*maxPoints/10,0),
          pendingWeight:parts.reduce((sum,p)=>sum+(p.score===null?p.weight*maxPoints:0),0),
        }:undefined;
        let points:number|null=maxPoints===0?0:score10===null?null:score10/10*maxPoints;
        if(c.optional){
          if(score10===null&&maxPoints>0)missingOptional++;
          points=points??0;
          groupExtra+=partial?.knownPoints??points;
        }else if(maxPoints>0){
          if(points===null){
            missingRequired++;
            if(partial){groupBase+=partial.knownPoints;basePresent++;}
          }else {groupBase+=points;basePresent++;}
        }
        return {conceptId:c.id,isExtra:!!c.optional,score10,maxPoints,points,...partial};
      });
      if(group.id==="g_flexibility")groupMoney-=cost;
      money+=groupMoney;base+=groupBase;extra+=groupExtra;
      return {groupId:group.id,groupName:group.name,basePoints:groupBase,baseMax,extraPoints:groupExtra,criteria:contributions};
    });
    if(!groups.some(g=>g.id==="g_flexibility"))money-=cost;
    const compositeScore=basePresent?roundPoints(base):null,extraPoints=roundPoints(extra);
    return {offerId:offer.id,
      totalMonetaryValue:money,compositeScore,extraPoints,finalScore:compositeScore===null?null:roundPoints(compositeScore+extraPoints),
      missingOptional,missingRequired,groupResults};
  });
  return [...raw].sort((a,b)=>Number(a.finalScore===null||a.missingRequired>0)-Number(b.finalScore===null||b.missingRequired>0)||(b.finalScore??-1)-(a.finalScore??-1));
}
