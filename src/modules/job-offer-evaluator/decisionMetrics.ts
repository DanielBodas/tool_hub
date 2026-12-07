import type { JobOffer } from "./types";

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

export function getDecisionMetrics(offer: JobOffer) {
  const values = offer.values ?? {};
  const fixed = readAmount(values.c_salary_base);
  const bonus = readAmount(values.c_bonus_annual);
  const annualHours = readAmount(offer.annualWorkHours, 8760) || null;
  const annualDays = readAmount(offer.annualWorkDays, 366) || null;
  const vacation = readAmount(values.c_vacation, 366);
  const remote=remoteDaysPerWeek(offer);
  const officeDays=remote===null?null:5-remote;
  const commuteMinutes = readAmount(values.c_commute);
  const commuteHours = officeDays === 0 ? 0
    : officeDays === null || commuteMinutes === null ? null
      : commuteMinutes * (annualDays ?? 220) * (officeDays / 5) / 60;

  return {
    fixed, bonus, annualHours, annualDays, vacation, remote, commuteHours,
    commuteUsesDefaultDays: commuteHours !== null && commuteHours > 0 && annualDays === null,
    cashTotal: fixed === null || bonus === null ? null : fixed + bonus,
    fixedPerHour: fixed === null || annualHours === null ? null : fixed / annualHours,
  };
}
