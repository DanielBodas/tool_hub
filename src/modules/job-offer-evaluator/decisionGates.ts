import {annualizeGrossSalary} from "./bonusAmount.ts";
import {activeFixedSalaryRange,fixedSalaryRangeText} from "./fixedSalaryRange.ts";
import {routeHoursPerWeek,routeMinutes} from "./decisionMetrics.ts";
import {conceptScore,objectiveValue,type FuelSettings} from "./initialData.ts";
import type {Concept,JobOffer} from "./types";

export type ConceptGate={op:"min"|"max";value:number};
export const FIXED_GATE="c_salary_base", TRIP_GATE="c_commute", TEAM_GATE="c_team_direct";
export type DecisionGates={
  minFixedAnnual?:number;
  maxCommuteMinutesOneWay?:number;
  maxCommuteHoursPerWeek?:number;
  requireDirectReports?:boolean;
  conceptRules?:Record<string,ConceptGate|null>;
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

const validId=(id:string)=>/^[a-zA-Z0-9_-]{1,120}$/.test(id)&&!["__proto__","prototype","constructor"].includes(id);
function validConceptGate(rule:unknown):rule is ConceptGate|null{
  if(rule===null)return true;
  if(!rule||typeof rule!=="object"||Array.isArray(rule))return false;
  const r=rule as Partial<ConceptGate>;
  return (r.op==="min"||r.op==="max")&&typeof r.value==="number"&&Number.isFinite(r.value)&&Math.abs(r.value)<=1e12;
}
function readConceptRules(value:unknown){
  if(!value||typeof value!=="object"||Array.isArray(value))return;
  return Object.fromEntries(Object.entries(value).filter(([id,rule])=>validId(id)&&validConceptGate(rule)));
}

export function isDecisionGates(value:unknown):value is DecisionGates {
  if(typeof value!=="object"||value===null||Array.isArray(value))return false;
  return Object.entries(value).every(([key,v])=>key==="requireDirectReports"?typeof v==="boolean":
    key==="conceptRules"?!!v&&typeof v==="object"&&!Array.isArray(v)&&Object.entries(v).length<=500&&Object.entries(v).every(([id,rule])=>validId(id)&&validConceptGate(rule)):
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
  const conceptRules=readConceptRules(raw.conceptRules);
  if(conceptRules)rules.conceptRules=conceptRules;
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

export function markedGateIds(gates:DecisionGates):string[]{
  if(gates.conceptRules)return Object.keys(gates.conceptRules);
  return [
    ...(gates.minFixedAnnual!==undefined?[FIXED_GATE]:[]),
    ...(gates.maxCommuteMinutesOneWay!==undefined||gates.maxCommuteHoursPerWeek!==undefined?[TRIP_GATE]:[]),
    ...(gates.requireDirectReports?[TEAM_GATE]:[]),
  ];
}

/** Editor entry point for older workspaces. An explicit empty selection stays empty. */
export function initializeConceptGates(value:unknown,concepts:Concept[],referenceSalary:number|null):DecisionGates{
  const prev=readDecisionGates(value);
  let next=prev;
  if(!prev.conceptRules){
    const legacy=markedGateIds(prev);
    next=legacy.length>0?{...prev,conceptRules:Object.fromEntries(legacy.map(id=>[id,null]))}:
      {...suggestedDecisionGates(referenceSalary),conceptRules:{[FIXED_GATE]:null,[TRIP_GATE]:null}};
  }
  for(const id of markedGateIds(next))if(!concepts.some(c=>c.id===id))next=toggleConceptGate(next,id,false);
  return next;
}

export function toggleConceptGate(gates:DecisionGates,id:string,marked:boolean):DecisionGates{
  if(!validId(id))return gates;
  const next={...gates,conceptRules:{...(gates.conceptRules??Object.fromEntries(markedGateIds(gates).map(key=>[key,null])))}};
  if(marked){
    if(!Object.hasOwn(next.conceptRules,id))next.conceptRules[id]=null;
    if(id===TEAM_GATE)next.requireDirectReports=true;
  }else{
    delete next.conceptRules[id];
    if(id===FIXED_GATE)delete next.minFixedAnnual;
    if(id===TRIP_GATE){delete next.maxCommuteHoursPerWeek;delete next.maxCommuteMinutesOneWay;}
    if(id===TEAM_GATE)delete next.requireDirectReports;
  }
  return next;
}

export const gateUsesScore=(concept:Concept)=>concept.scoreMode==="personal"||concept.scoreMode==="both";
export const gateIsBoolean=(concept:Concept)=>!gateUsesScore(concept)&&concept.unit==="BOOLEAN"&&(!concept.objectiveSource||concept.objectiveSource==="value");
export const specialGate=(id:string)=>[FIXED_GATE,TRIP_GATE,TEAM_GATE].includes(id);

type CheckState="passes"|"pending"|"fails";
export type DecisionGateCheck={
  id:string; label:string;state:CheckState;detail:string;
};
export type DecisionGateResult={
  state:CheckState|"reference"|"not_configured";checks:DecisionGateCheck[];
};
const number=new Intl.NumberFormat("es-ES",{maximumFractionDigits:2});
const money=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:2,minimumFractionDigits:0});
const showMinutes=(value:number)=>`${number.format(value)} min de ida`;
const showHours=(value:number)=>`${number.format(value)} h/semana`;

export function evaluateDecisionGates(offer:JobOffer,concepts:Concept[],rules:DecisionGates,fuel?:FuelSettings,mealSaving?:number):DecisionGateResult {
  if(offer.isCurrent)return {state:"reference",checks:[]};
  const applied=readDecisionGates(rules);
  const checks:DecisionGateCheck[]=[];
  const selected=new Set(markedGateIds(applied));
  const pending=(id:string,label:string)=>checks.push({id,label,state:"pending",detail:"Límite sin configurar"});
  const fixed=selected.has(FIXED_GATE),trip=selected.has(TRIP_GATE),team=selected.has(TEAM_GATE);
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
  if(fixed&&applied.minFixedAnnual===undefined)pending(FIXED_GATE,"Fijo bruto");
  if(fixed){
    const range=activeFixedSalaryRange(offer,concepts),limit=applied.minFixedAnnual;
    if(range&&limit!==undefined){
      checks.push({id:"minFixedAnnual",label:"Fijo bruto",state:range.min>=limit?"passes":range.max<limit?"fails":"pending",
        detail:`${fixedSalaryRangeText(range)} · Mínimo: ${money.format(limit)}/año${range.min<limit&&range.max>=limit?" · A confirmar":""}`});
    }else measured("minFixedAnnual","Fijo bruto",annualizeGrossSalary(offer.values,concepts),(n,limit)=>n>=limit,
      n=>money.format(n)+"/año","Salario fijo sin confirmar");
  }
  const daily=routeMinutes(offer);
  if(trip&&applied.maxCommuteMinutesOneWay===undefined&&applied.maxCommuteHoursPerWeek===undefined)pending(TRIP_GATE,"Trayecto");
  if(trip)measured("maxCommuteMinutesOneWay","Trayecto de ida",daily===null?null:daily/2,(n,limit)=>n<=limit,
    showMinutes,"Tiempo de ida sin confirmar");
  if(trip)measured("maxCommuteHoursPerWeek","Trayecto semanal",routeHoursPerWeek(offer),(n,limit)=>n<=limit,
    showHours,"Falta confirmar tiempo de ida o días de oficina");
  if(team){
    const reports=offer.values?.[DIRECT_REPORTS_CONFIRMED];
    checks.push({id:"requireDirectReports",label:"Equipo directo",
      state:reports===true?"passes":reports===false?"fails":"pending",
      detail:reports===true?"Personas a cargo confirmadas":reports===false?"El puesto no tiene personas a cargo":"No consta si hay personas a cargo"});
  }
  for(const concept of concepts){
    const id=concept.id;
    if(!selected.has(id)||specialGate(id))continue;
    const rule=applied.conceptRules?.[id];
    if(!rule){pending(id,concept.name);continue;}
    const raw=gateUsesScore(concept)?conceptScore(concept,offer,fuel,concepts,mealSaving):objectiveValue(concept,offer,fuel,concepts,mealSaving);
    const value=typeof raw==="boolean"?Number(raw):typeof raw==="number"&&Number.isFinite(raw)?raw:null;
    const display=(n:number)=>gateIsBoolean(concept)?(n===1?"Sí":"No"):`${number.format(n)}${gateUsesScore(concept)?"/10":""}`;
    const passes=value!==null&&(gateIsBoolean(concept)?value===rule.value:rule.op==="min"?value>=rule.value:value<=rule.value);
    checks.push({id,label:concept.name,state:value===null?"pending":passes?"passes":"fails",
      detail:`${value===null?"Sin dato":display(value)} · ${gateIsBoolean(concept)?"Debe ser":rule.op==="min"?"Mínimo":"Máximo"}: ${display(rule.value)}`});
  }
  return {checks,state:checks.length===0?"not_configured"
    :checks.some(check=>check.state==="fails")?"fails"
    :checks.some(check=>check.state==="pending")?"pending":"passes"};
}
