import {annualizeGrossSalary} from "./bonusAmount.ts";
import {evaluateJobOffers, type FuelSettings} from "./initialData.ts";
import {markedGateIds, FIXED_GATE, type DecisionGates} from "./decisionGates.ts";
import type {ApplicationEvent, Concept, ConceptGroup, EvaluationResult, JobApplication, JobOffer, OfferStatus, SalaryRange} from "./types";

export const applicationStages: ReadonlyArray<{id:OfferStatus;label:string}> = [
  {id:"saved",label:"Por aplicar"},
  {id:"applied",label:"Aplicado · esperando"},
  {id:"hr_interview",label:"Entrevista RRHH"},
  {id:"technical_interview",label:"Entrevista técnica / responsable"},
  {id:"final_interview",label:"Entrevista final / dirección"},
  {id:"interviewing",label:"Entrevista (sin especificar)"},
  {id:"hr_offer",label:"Oferta RRHH"},
  {id:"received",label:"Oferta recibida"},
  {id:"negotiating",label:"En negociación"},
  {id:"accepted",label:"Aceptada"},
  {id:"rejected",label:"No seleccionado"},
  {id:"cancelled",label:"Proceso cancelado"},
  {id:"withdrawn",label:"Retirada por mí"},
  {id:"discarded",label:"Descartada"},
];
const closed=new Set<OfferStatus>(["accepted","rejected","cancelled","withdrawn","discarded"]);
export const isClosedApplication=(offer:JobOffer)=>!offer.isCurrent&&closed.has(offer.status);
export const applicationStageLabel=(status:OfferStatus)=>status==="current"?"Puesto actual":applicationStages.find(s=>s.id===status)?.label??"Sin estado";
export function validApplicationStatus(value:unknown):value is OfferStatus{
  return value==="current"||applicationStages.some(s=>s.id===value);
}
export const localDate=()=>new Date().toLocaleDateString("sv-SE");
export const validDate=(value:unknown):value is string=>{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+"T00:00:00Z");
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
};
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const optional=(value:unknown,test:(v:unknown)=>boolean)=>value===undefined||test(value);
const shortText=(value:unknown,max:number)=>typeof value==="string"&&value.length<=max;
export const MAX_SALARY=1_000_000;
const salaryNumber=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=MAX_SALARY;
export function validSalaryRange(value:unknown):value is SalaryRange{
  if(!object(value)||!optional(value.min,salaryNumber)||!optional(value.max,salaryNumber))return false;
  return (value.min!==undefined||value.max!==undefined)&&(value.min===undefined||value.max===undefined||Number(value.min)<=Number(value.max));
}
export function validSourceUrl(value:unknown):value is string{
  if(typeof value!=="string"||value.length>2000)return false;
  try {const url=new URL(value);return ["https:","http:"].includes(url.protocol)&&!url.username&&!url.password;}catch{return false;}
}
export function validApplication(value:unknown):value is JobApplication{
  if(!object(value))return false;
  return optional(value.sourceUrl,validSourceUrl)&&optional(value.description,v=>shortText(v,20000))&&
    optional(value.advertisedSalary,validSalaryRange)&&optional(value.targetSalary,validSalaryRange)&&
    optional(value.history,v=>Array.isArray(v)&&v.length<=250&&v.every(event=>object(event)&&validApplicationStatus(event.status)&&
      event.status!=="current"&&validDate(event.date)&&optional(event.note,n=>shortText(n,2000))));
}
export function appendApplicationEvent(history:ApplicationEvent[]|undefined,event:ApplicationEvent):ApplicationEvent[]{
  return [...(history??[]),event];
}
const money=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0});
export const formatSalary=(n:number)=>money.format(n);
export function formatSalaryRange(range?:SalaryRange){
  if(!range)return "Sin informar";
  if(range.min!==undefined&&range.max!==undefined)return range.min===range.max?formatSalary(range.min):`${formatSalary(range.min)} – ${formatSalary(range.max)}`;
  return range.min!==undefined?`Desde ${formatSalary(range.min)}`:range.max!==undefined?`Hasta ${formatSalary(range.max)}`:"Sin informar";
}
const round=(n:number)=>Math.round(n*100)/100;
const criteria=(result:EvaluationResult)=>result.groupResults.flatMap(g=>g.criteria).filter(c=>c.maxPoints>0);

/** Unknown criteria stay unknown: the range is the mathematical floor and ceiling, not a prediction. */
export function scoreBounds(result:EvaluationResult){
  let low=0,pendingWeight=0,total=0;
  for(const item of criteria(result)){
    total+=item.maxPoints;
    if(item.score10===null)pendingWeight+=item.maxPoints;
    else low+=item.points??0;
  }
  return {low:round(low),high:round(low+pendingWeight),total:round(total),
    coverage:total?Math.round((total-pendingWeight)/total*100):0};
}
function salaryConcept(concepts:Concept[]){
  const c=concepts.find(c=>c.id===FIXED_GATE);
  return c&&c.scoreMode!=="personal"&&(!c.objectiveSource||c.objectiveSource==="value")&&
    (c.unit==="EUR_YEAR"||c.unit==="EUR_MONTH")?c:undefined;
}
export function withScenarioSalary(offer:JobOffer,concepts:Concept[],annual:number):JobOffer|null{
  const c=salaryConcept(concepts);
  return c?{...offer,values:{...offer.values,[c.id]:c.unit==="EUR_MONTH"?annual/12:annual}}:null;
}
type Model={concepts:Concept[];groups:ConceptGroup[];fuel:FuelSettings;mealSaving:number};
export function salaryScenario(offer:JobOffer,annual:number,model:Model){
  const scenario=withScenarioSalary(offer,model.concepts,annual);
  return scenario?scoreBounds(evaluateJobOffers([scenario],model.concepts,model.groups,model.fuel,model.mealSaving)[0]):null;
}
/** Compare only criteria scored on both sides; no mean imputation or hidden assumptions.
 * Search a 1k gross/year grid above the reference and the active salary gate.
 * Custom, non-monotonic salary curves are allowed; never extrapolate from slope.
 */
export function salaryParity(offer:JobOffer,reference:JobOffer|undefined,model:Model,gates:DecisionGates){
  if(!reference||reference.id===offer.id)return null;
  const {concepts,groups,fuel,mealSaving}=model;
  const currentSalary=annualizeGrossSalary(reference.values,concepts);
  if(currentSalary===null||!salaryConcept(concepts))return null;
  const gate=markedGateIds(gates).includes(FIXED_GATE)?gates.minFixedAnnual??0:0;
  const floor=Math.ceil(Math.max(currentSalary,gate)/1000)*1000;
  if(floor>MAX_SALARY)return null;
  const ref=evaluateJobOffers([reference],concepts,groups,fuel,mealSaving)[0];
  const base=withScenarioSalary(offer,concepts,floor)!;
  const first=evaluateJobOffers([base],concepts,groups,fuel,mealSaving)[0];
  const referenceKnown=new Map(criteria(ref).filter(c=>c.score10!==null).map(c=>[c.conceptId,c]));
  const comparable=criteria(first).filter(c=>c.score10!==null&&referenceKnown.has(c.conceptId));
  const ids=new Set(comparable.map(c=>c.conceptId));
  const coverage=scoreBounds(first).total?Math.round(comparable.reduce((n,c)=>n+c.maxPoints,0)/criteria(first).reduce((n,c)=>n+c.maxPoints,0)*100):0;
  const limit=Math.min(MAX_SALARY,Math.max(300000,floor+200000));
  const refPoints=comparable.reduce((n,c)=>n+(referenceKnown.get(c.conceptId)?.points??0),0);
  // One comparable criterion is merely a salary floor, not a job comparison.
  if(!ids.has(FIXED_GATE)||comparable.length<2)return {salary:null,coverage,limit,floor,insufficient:true};
  for(let salary=floor;salary<=limit;salary+=1000){
    const candidate=withScenarioSalary(offer,concepts,salary)!;
    const result=evaluateJobOffers([candidate],concepts,groups,fuel,mealSaving)[0];
    const matched=criteria(result).filter(c=>ids.has(c.conceptId));
    if(matched.every(c=>c.score10!==null)&&matched.reduce((n,c)=>n+(c.points??0),0)>=refPoints-1e-8){
      return {salary,coverage,limit,floor,insufficient:false};
    }
  }
  return {salary:null,coverage,limit,floor,insufficient:false};
}

export type OpportunityDraft={
  status:OfferStatus; date:string; eventNote:string; sourceUrl:string; description:string;
  advertisedMin:string; advertisedMax:string; targetMin:string; targetMax:string;
};
export function opportunityDraft(offer?:JobOffer):OpportunityDraft{
  const a=offer?.application;
  return {status:validApplicationStatus(offer?.status)&&offer.status!=="current"?offer.status:"saved",
    date:a?.history?.at(-1)?.date??(offer?"":localDate()),eventNote:"",
    sourceUrl:a?.sourceUrl??"",description:a?.description??"",
    advertisedMin:a?.advertisedSalary?.min?.toString()??"",advertisedMax:a?.advertisedSalary?.max?.toString()??"",
    targetMin:a?.targetSalary?.min?.toString()??"",targetMax:a?.targetSalary?.max?.toString()??""};
}
function parseRange(min:string,max:string):SalaryRange|undefined{
  return min.trim()||max.trim()?{...(min.trim()?{min:Number(min)}:{}),...(max.trim()?{max:Number(max)}:{})}:undefined;
}
export function applicationFromDraft(draft:OpportunityDraft,existing?:JobOffer):
  {application:JobApplication;error?:never}|{error:string;application?:never}{
  const advertisedSalary=parseRange(draft.advertisedMin,draft.advertisedMax);
  const targetSalary=parseRange(draft.targetMin,draft.targetMax);
  if(advertisedSalary&&!validSalaryRange(advertisedSalary))return {error:"Revisa el rango anunciado: mínimo ≤ máximo, de 0 a 1.000.000 €."};
  if(targetSalary&&!validSalaryRange(targetSalary))return {error:"Revisa tu rango objetivo: mínimo ≤ máximo, de 0 a 1.000.000 €."};
  const sourceUrl=draft.sourceUrl.trim();
  if(sourceUrl&&!validSourceUrl(sourceUrl))return {error:"Introduce un enlace válido que empiece por https:// o http://."};
  const previous=existing?.application?.history??[];
  const stageChanged=!existing||existing.status!==draft.status;
  const eventNote=draft.eventNote.trim();
  const record=stageChanged||!!eventNote||(!!draft.date&&draft.date!==previous.at(-1)?.date);
  if(record&&!validDate(draft.date))return {error:"Indica la fecha del nuevo estado o de la entrevista."};
  const history=record?appendApplicationEvent(previous,{status:draft.status,date:draft.date,...(eventNote?{note:eventNote}:{})}):previous;
  const application:JobApplication={...(sourceUrl?{sourceUrl}:{}),...(draft.description.trim()?{description:draft.description.trim()}:{}),
    ...(advertisedSalary?{advertisedSalary}:{}),...(targetSalary?{targetSalary}:{}),...(history.length?{history}:{})};
  return validApplication(application)?{application}:{error:"Revisa los datos de candidatura (máximo 250 hitos y 2.000 caracteres por hito)."};
}

