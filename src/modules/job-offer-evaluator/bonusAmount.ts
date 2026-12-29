import type {Concept, JobOffer} from "./types";

export const BONUS_ID="c_bonus_annual";
export const FIXED_ID="c_salary_base";
type BonusOffer=Pick<JobOffer,"values"|"annualBonusPercent">;

const amount=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)&&value>=0?value:null;

function grossUnit(concept:Concept|undefined){
  return concept&&concept.scoreMode!=="personal"&&(!concept.objectiveSource||concept.objectiveSource==="value")&&
    (concept.unit==="EUR_YEAR"||concept.unit==="EUR_MONTH")?concept.unit:null;
}

export function isFixedSalaryConcept(concept:Concept):boolean {
  return concept.id===FIXED_ID&&grossUnit(concept)!==null;
}

export function isMonetaryBonus(concept:Concept):boolean {
  return concept.id===BONUS_ID&&grossUnit(concept)!==null;
}

export function annualizeGrossSalary(values:JobOffer["values"],concepts?:Concept[]):number|null {
  const unit=concepts?grossUnit(concepts.find(c=>c.id===FIXED_ID)):"EUR_YEAR";
  const salary=amount(values?.[FIXED_ID]);
  if(!unit||salary===null)return null;
  return amount(unit==="EUR_MONTH"?salary*12:salary);
}

function annualFromPercent(offer:BonusOffer,concepts?:Concept[]):number|null {
  const percent=amount(offer.annualBonusPercent);
  const salary=annualizeGrossSalary(offer.values,concepts);
  if(percent===null||salary===null)return null;
  const annual=amount(salary*(percent/100));
  // Keep cent precision where rounding is safe for JS numbers.
  return annual===null||annual>Number.MAX_SAFE_INTEGER/100?annual:Math.round((annual+Number.EPSILON)*100)/100;
}

export function annualBonusAmount(offer:BonusOffer,concepts?:Concept[]):number|null {
  const unit=concepts?grossUnit(concepts.find(c=>c.id===BONUS_ID)):"EUR_YEAR";
  if(!unit)return null;
  if(offer.annualBonusPercent!==undefined)return annualFromPercent(offer,concepts);
  const money=amount(offer.values?.[BONUS_ID]);
  return money===null?null:amount(unit==="EUR_MONTH"?money*12:money);
}

export function percentBonusForConcept(offer:BonusOffer,concept:Concept,concepts?:Concept[]):number|undefined {
  const annual=annualFromPercent(offer,concepts);
  return annual===null?undefined:concept.unit==="EUR_MONTH"?annual/12:annual;
}
