import {annualizeGrossSalary} from "./bonusAmount.ts";
import {routeHoursPerWeek,routeMinutes} from "./decisionMetrics.ts";
import type {Concept,JobOffer} from "./types";

export type DecisionGates={
  minFixedAnnual?:number;
  maxCommuteMinutesOneWay?:number;
  maxCommuteHoursPerWeek?:number;
  requireDirectReports?:boolean;
};
export const EMPTY_DECISION_GATES:Readonly<DecisionGates>=Object.freeze({});
export const DIRECT_REPORTS_CONFIRMED="c_direct_reports_confirmed";
export const gateNumberLimits={
  minFixedAnnual:Number.MAX_SAFE_INTEGER,
  maxCommuteMinutesOneWay:720,
  maxCommuteHoursPerWeek:120,
} as const;
type NumericGate=keyof typeof gateNumberLimits;
const validNumber=(value:unknown,max:number):value is number=>
  typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=max;

export function isDecisionGates(value:unknown):value is DecisionGates {
  if(typeof value!=="object"||value===null||Array.isArray(value))return false;
  return Object.entries(value).every(([key,v])=>key==="requireDirectReports"?typeof v==="boolean":
    Object.hasOwn(gateNumberLimits,key)&&validNumber(v,gateNumberLimits[key as NumericGate]));
}

export function readDecisionGates(value:unknown):DecisionGates {
  if(typeof value!=="object"||value===null||Array.isArray(value))return {};
  const raw=value as Partial<Record<keyof DecisionGates,unknown>>;
  const rules:DecisionGates={};
  for(const key of Object.keys(gateNumberLimits) as NumericGate[]){
    const limit=raw[key];
    if(validNumber(limit,gateNumberLimits[key]))rules[key]=limit;
  }
  if(raw.requireDirectReports===true)rules.requireDirectReports=true;
  return rules;
}

/** Opinionated starting point only. These rules never activate until explicitly saved. */
export function suggestedDecisionGates(referenceSalary:number|null):Required<Pick<DecisionGates,NumericGate>> {
  const hasReference=validNumber(referenceSalary,1e9)&&referenceSalary>0;
  return {
    minFixedAnnual:hasReference?Math.ceil(referenceSalary*1.1/5000)*5000:65000,
    maxCommuteMinutesOneWay:45,
    maxCommuteHoursPerWeek:4,
  };
}

type CheckState="passes"|"pending"|"fails";
export type DecisionGateCheck={
  id:keyof DecisionGates; label:string;state:CheckState;detail:string;
};
export type DecisionGateResult={
  state:CheckState|"reference"|"not_configured";checks:DecisionGateCheck[];
};
const number=new Intl.NumberFormat("es-ES",{maximumFractionDigits:2});
const money=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:2,minimumFractionDigits:0});
const showMinutes=(value:number)=>`${number.format(value)} min de ida`;
const showHours=(value:number)=>`${number.format(value)} h/semana`;

export function evaluateDecisionGates(offer:JobOffer,concepts:Concept[],rules:DecisionGates):DecisionGateResult {
  if(offer.isCurrent)return {state:"reference",checks:[]};
  const applied=readDecisionGates(rules);
  const checks:DecisionGateCheck[]=[];
  const measured=(
    id:NumericGate,label:string,value:number|null,pass:(n:number,limit:number)=>boolean,
    format:(n:number)=>string,missing:string
  )=>{
    const limit=applied[id];
    if(limit===undefined)return;
    const target=`${id==="minFixedAnnual"?"Mínimo":"Máximo"}: ${format(limit)}`;
    checks.push({id,label,state:value===null?"pending":pass(value,limit)?"passes":"fails",
      detail:value===null?`${missing} · ${target}`:`${format(value)} · ${target}`});
  };
  measured("minFixedAnnual","Fijo bruto",annualizeGrossSalary(offer.values,concepts),(n,limit)=>n>=limit,
    n=>money.format(n)+"/año","Salario fijo sin confirmar");
  const daily=routeMinutes(offer);
  measured("maxCommuteMinutesOneWay","Trayecto de ida",daily===null?null:daily/2,(n,limit)=>n<=limit,
    showMinutes,"Tiempo de ida sin confirmar");
  measured("maxCommuteHoursPerWeek","Trayecto semanal",routeHoursPerWeek(offer),(n,limit)=>n<=limit,
    showHours,"Falta confirmar tiempo de ida o días de oficina");
  if(applied.requireDirectReports){
    const reports=offer.values?.[DIRECT_REPORTS_CONFIRMED];
    checks.push({id:"requireDirectReports",label:"Equipo directo",
      state:reports===true?"passes":reports===false?"fails":"pending",
      detail:reports===true?"Personas a cargo confirmadas":reports===false?"El puesto no tiene personas a cargo":"No consta si hay personas a cargo"});
  }
  return {checks,state:checks.length===0?"not_configured"
    :checks.some(check=>check.state==="fails")?"fails"
    :checks.some(check=>check.state==="pending")?"pending":"passes"};
}
