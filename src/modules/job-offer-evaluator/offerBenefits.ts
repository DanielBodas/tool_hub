import {workCalendar} from "./workCalendar.ts";
import {readAmount} from "./decisionMetrics.ts";
import type {Concept,JobOffer} from "./types";

export const DEFAULT_MEAL_SAVING=8;
export const MAX_MEAL_SAVING=100;
export const isMealSaving=(value:unknown):value is number=>readAmount(value,MAX_MEAL_SAVING)!==null;
export const readMealSaving=(value:unknown)=>isMealSaving(value)?value:DEFAULT_MEAL_SAVING;
export const MEAL_ID="c_meal_vouchers";
export const mealTypes=["Sin ayuda","Comedor pagado","Cheque restaurante"] as const;
export const mealFields={kind:"meal_kind",face:"meal_face",used:"meal_used"} as const;
export const equityFields={kind:"equity_kind",investment:"equity_investment",value:"equity_employer_value"} as const;
export const benefitNumbers={
  [mealFields.face]:{label:"Importe del cheque (€/año)",max:1e6},
  [mealFields.used]:{label:"Importe que aprovecharías (€/año)",max:1e6},
  [equityFields.investment]:{label:"Dinero que aportas tú (€)",max:1e9},
  [equityFields.value]:{label:"Ventaja que aporta la empresa (€/año)",max:1e9},
} as const;

export const isMealBenefit=(c:Concept|undefined)=>!!c&&c.id===MEAL_ID&&
  (c.unit==="EUR_YEAR"||c.unit==="EUR_MONTH")&&c.scoreMode!=="personal"&&(!c.objectiveSource||c.objectiveSource==="value");

export const mealLabel=(c:Concept)=>isMealBenefit(c)&&["Comedor o transporte","Subvención Comedor / Cheque Gourmet"].includes(c.name)?"Comida":c.name;
export const compensationLabel=(g:{id:string;name:string})=>g.id==="g_direct"&&g.name==="Retribución fija"?"Retribución y beneficios":g.name;
export const mealKind=(values:JobOffer["values"])=>{
  const n=values[mealFields.kind];
  return n===0||n===1||n===2?n:null;
};
export function mealBenefit(offer:Pick<JobOffer,"values"|"annualWorkDays"|"annualWorkHours"|"workHoursPerDay">,concept?:Concept,mealSaving=DEFAULT_MEAL_SAVING){
  const {values}=offer;
  const saving=readMealSaving(mealSaving);
  const kind=mealKind(values);
  const number=(field:keyof typeof benefitNumbers)=>readAmount(values[field],benefitNumbers[field].max);
  const {days,estimatedDays}=workCalendar(offer);
  const face=number(mealFields.face),used=number(mealFields.used);
  const old=isMealBenefit(concept)?readAmount(values[MEAL_ID]):null;
  const legacy=old===null?null:readAmount(old*(concept?.unit==="EUR_MONTH"?12:1));
  const annual=kind===0?0:kind===1?days!==null?Math.round(days*saving*100)/100:null
    :kind===2?face===0?0:face!==null&&used!==null&&used<=face?used:null:legacy;
  return {kind,annual,days,saving,face,estimatedDays};
}

export function equityBenefit(values:JobOffer["values"]){
  const kind=values[equityFields.kind]===1?"available":values[equityFields.kind]===0?"none":null;
  return {kind,investment:kind==="available"?readAmount(values[equityFields.investment],benefitNumbers[equityFields.investment].max):null,
    annual:kind==="available"?readAmount(values[equityFields.value],benefitNumbers[equityFields.value].max):kind==="none"?0:null};
}

export function validateBenefitValues(values:JobOffer["values"]){
  for(const key of [mealFields.kind,equityFields.kind]){
    if(values[key]===undefined)continue;
    if(key===mealFields.kind?mealKind(values)===null:equityBenefit(values).kind===null)return false;
  }
  for(const [key,{max}] of Object.entries(benefitNumbers)){
    const value=values[key];if(value===undefined)continue;
    if(readAmount(value,max)===null)return false;
  }
  const face=readAmount(values[mealFields.face]),used=readAmount(values[mealFields.used]);
  return mealKind(values)!==2||face===null||used===null||used<=face;
}
