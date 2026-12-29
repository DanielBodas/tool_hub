import {isTrainingAccess} from "./developmentRubric.ts";
import {workCalendar} from "./workCalendar.ts";
import {mealBenefit,MEAL_ID} from "./offerBenefits.ts";
import type {Concept, EvaluationResult, JobOffer} from "./types";
import {confirmedOfficeDaysPerWeek, readAmount, routeDistance} from "./decisionMetrics.ts";
import type {FuelSettings} from "./initialData";

export function baseScoreInterval(result:EvaluationResult|undefined) {
  if(!result||!result.missingRequired)return null;
  let earned=0,pending=0,total=0;
  for(const group of result.groupResults){
    earned+=group.basePoints;
    total+=group.baseMax;
    for(const criterion of group.criteria){
      if(!criterion.isExtra&&criterion.points===null)pending+=criterion.pendingWeight??criterion.maxPoints;
    }
  }
  if(pending<=0)return null;
  return {low:Math.min(total,earned),high:Math.min(total,earned+pending)};
}

export const preventsConclusion=(states:readonly string[])=>states.some(s=>s==="pending"||s==="fails");

const annualMoney=(concept:Concept|undefined,value:unknown):number|null=>{
  if(!concept||concept.scoreMode==="personal"||(concept.objectiveSource&&concept.objectiveSource!=="value"))return null;
  const amount=readAmount(value);
  if(amount===null)return null;
  return concept.unit==="EUR_YEAR"?amount:concept.unit==="EUR_MONTH"?readAmount(amount*12):null;
};

export function comparisonBenefits(offer:JobOffer,concepts:Concept[],mealSaving?:number) {
  const values=offer.values??{};
  const find=(id:string)=>concepts.find(c=>c.id===id);
  const health=find("c_health");
  const medical=health?.unit==="BOOLEAN"&&health.scoreMode!=="personal"&&(!health.objectiveSource||health.objectiveSource==="value");
  const raw=values.c_health;
  return {
    health:medical?(raw===true||raw===1?true:raw===false||raw===0?false:null):null,
    pension:annualMoney(find("c_pension"),values.c_pension),
    meal:mealBenefit(offer,find(MEAL_ID),mealSaving).annual,
    transport:annualMoney(find("c_transport"),values.c_transport),

  };
}

export function comparisonOneOffs(offer:JobOffer,concepts:Concept[]) {
  const values=offer.values??{};
  const signOn=concepts.find(c=>c.id==="c_sign_on");
  const oneOff=signOn?.unit==="CUSTOM"&&signOn.customUnit==="€ (pago único)"&&signOn.scoreMode!=="personal"&&(!signOn.objectiveSource||signOn.objectiveSource==="value");
  const training=concepts.find(c=>c.id==="c_training");
  return {
    training:isTrainingAccess(training)?readAmount(values.c_training):annualMoney(training,values.c_training),
    signOn:oneOff?readAmount(values.c_sign_on):null,
  };
}

/** Conditional estimate, never assumes a hybrid schedule that has not been entered. */
export function comparisonFuel(offer:JobOffer,fuel:FuelSettings):number|null {
  const office=confirmedOfficeDaysPerWeek(offer);
  if(office===0)return 0;
  const distance=routeDistance(offer);
  if(office===null||distance===null)return null;
  const weeks=(workCalendar(offer).days??220)/5;
  return readAmount(Math.round(weeks*office*distance*2/100*fuel.consumptionL100*fuel.priceEurL));
}
