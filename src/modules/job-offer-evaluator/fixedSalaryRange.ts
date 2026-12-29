import {annualizeGrossSalary, FIXED_ID, isFixedSalaryConcept} from "./bonusAmount.ts";
import type {Concept, FixedSalaryRange, JobOffer} from "./types";

export type SalaryDraft = {mode:"fixed"|"range";amount:string;min:string;max:string};
export type SalaryDraftResult = {value?:number;range?:FixedSalaryRange;error?:string;field?:"fixed"|"min"|"max"};
const amount=(value:unknown):value is number=>typeof value==="number"&&Number.isFinite(value)&&value>=0;
export function isFixedSalaryRange(value:unknown):value is FixedSalaryRange {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const {min,max}=value as Partial<FixedSalaryRange>;
  return amount(min)&&amount(max)&&min<=max;
}
const annualFactor=(concept:Concept)=>concept.unit==="EUR_MONTH"?12:1;
const parse=(text:string)=>text.trim()===""?undefined:Number(text);

/** Save real range endpoints in annual euros, with the lower endpoint as the
 * scalar used by the existing scoring/bonus engine. Never guess a missing bound. */
export function readSalaryDraft(draft:SalaryDraft,concept:Concept):SalaryDraftResult {
  const factor=annualFactor(concept);
  if(draft.mode==="fixed"){
    const value=parse(draft.amount);
    if(value===undefined)return {};
    return amount(value)&&amount(value*factor)?{value}:{error:"Introduce un salario válido.",field:"fixed"};
  }
  const min=parse(draft.min),max=parse(draft.max);
  if(min===undefined&&max===undefined)return {};
  if(!amount(min)||!amount(min*factor))return {error:"Introduce un salario mínimo válido.",field:"min"};
  if(!amount(max)||!amount(max*factor))return {error:"Introduce un salario máximo válido.",field:"max"};
  if(max<min)return {error:"El salario máximo no puede ser inferior al mínimo.",field:"max"};
  return {value:min,range:{min:min*factor,max:max*factor}};
}

export function salaryDraftFor(offer:JobOffer|undefined,concept:Concept|undefined):SalaryDraft{
  const fixed=offer?.values[FIXED_ID];
  const range=offer&&concept?activeFixedSalaryRange(offer,[concept]):undefined;
  const factor=concept?annualFactor(concept):1;
  return {mode:range?"range":"fixed",amount:!range&&typeof fixed==="number"?String(fixed):"",
    min:range?String(range.min/factor):"",max:range?String(range.max/factor):""};
}

/** Only an active, compatible criterion may expose a range. Old hidden
 * application.advertisedSalary is not silently treated as a scored salary. */
export function activeFixedSalaryRange(offer:Pick<JobOffer,"values"|"fixedSalaryRange">,concepts?:Concept[]):FixedSalaryRange|undefined{
  const range=offer.fixedSalaryRange;
  if(!isFixedSalaryRange(range)||concepts&&!concepts.some(isFixedSalaryConcept))return;
  const salary=annualizeGrossSalary(offer.values,concepts);
  if(salary!==null&&Math.abs(salary-range.min)<=Math.max(1e-6,Math.abs(range.min)*Number.EPSILON*4))return range;
}

const money=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",minimumFractionDigits:0,maximumFractionDigits:2});
export function fixedSalaryRangeText(range:FixedSalaryRange,unit:Concept["unit"]="EUR_YEAR"){
  const factor=unit==="EUR_MONTH"?12:1;
  return `${money.format(range.min/factor)} – ${money.format(range.max/factor)}/${unit==="EUR_MONTH"?"mes":"año"}`;
}
