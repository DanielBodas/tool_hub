import {annualBonusAmount} from "./bonusAmount.ts";
import type { Concept, JobOffer } from "./types";

export function readAmount(value: unknown, max = Infinity): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max
    ? value
    : null;
}

export function remoteDaysPerWeek(offer:Pick<JobOffer,"workModality"|"officeDaysPerWeek"|"values">):number|null {
  if(offer.workModality==="remoto")return 5;
  if(offer.workModality==="presencial")return 0;
  const office=readAmount(offer.officeDaysPerWeek,5);
  if(office!==null)return 5-office;
  return readAmount(offer.values?.c_telework,5)??(offer.workModality==="hibrido"?2:null);
}

/** The measured frequency must be known, not the old hybrid form's two-remote-day fallback. */
export function confirmedOfficeDaysPerWeek(offer:Pick<JobOffer,"workModality"|"officeDaysPerWeek"|"values">):number|null {
  if(offer.workModality==="remoto")return 0;
  if(offer.workModality==="presencial")return 5;
  const office=readAmount(offer.officeDaysPerWeek,5);
  if(office!==null)return office;
  const remote=readAmount(offer.values?.c_telework,5);
  return remote===null?null:5-remote;
}

export function savedRouteMinutes(offer:Pick<JobOffer,"commuteMinutesRoundTrip"|"values">):number|null {
  return readAmount(offer.commuteMinutesRoundTrip,1440)??readAmount(offer.values?.c_commute,1440);
}

export function routeMinutes(offer:JobOffer):number|null {
  return remoteDaysPerWeek(offer)===5?0:savedRouteMinutes(offer);
}

export function routeHoursPerWeek(offer:JobOffer):number|null {
  const office=confirmedOfficeDaysPerWeek(offer);
  if(office===0)return 0;
  const minutes=savedRouteMinutes(offer);
  return office===null||minutes===null?null:office*minutes/60;
}

export function routeDistance(offer:JobOffer):number|null {
  return remoteDaysPerWeek(offer)===5?0:readAmount(offer.commuteKmOneWay);
}

export function getDecisionMetrics(offer: JobOffer,concepts?:Concept[]) {
  const values = offer.values ?? {};
  const manualValue=(id:string,unit:Concept["unit"],max=Infinity)=>{
    const concept=concepts?.find(c=>c.id===id);
    if(concepts&&(!concept||concept.scoreMode==="personal"||(concept.objectiveSource&&concept.objectiveSource!=="value")))return null;
    const value=readAmount(values[id],max);
    if(!concept||concept.unit===unit)return value;
    return unit==="EUR_YEAR"&&concept.unit==="EUR_MONTH"&&value!==null?value*12:null;
  };
  const fixed = manualValue("c_salary_base","EUR_YEAR");
  const bonus = annualBonusAmount(offer,concepts);
  const annualHours = readAmount(offer.annualWorkHours, 8760) || null;
  const annualDays = readAmount(offer.annualWorkDays, 366) || null;
  const vacation = manualValue("c_vacation","DAYS_YEAR",366);
  const remote=remoteDaysPerWeek(offer);
  const officeDays=remote===null?null:5-remote;
  const commuteMinutes=routeMinutes(offer);
  const commuteHours = officeDays === 0 ? 0
    : officeDays === null || commuteMinutes === null ? null
      : commuteMinutes * (annualDays ?? 220) * (officeDays / 5) / 60;

  return {
    fixed, bonus, annualHours, annualDays, vacation, remote, commuteHours,commuteMinutes,commuteKm:routeDistance(offer),commuteHoursWeek:routeHoursPerWeek(offer),
    commuteUsesDefaultDays: commuteHours !== null && commuteHours > 0 && annualDays === null,
    cashTotal: fixed === null || bonus === null ? null : fixed + bonus,
    fixedPerHour: fixed === null || annualHours === null ? null : fixed / annualHours,
  };
}
