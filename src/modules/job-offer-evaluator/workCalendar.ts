import type {JobOffer} from "./types.ts";
export const DEFAULT_HOURS_PER_DAY=8;
export const isWorkHoursPerDay=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0.25&&n<=24;

export function workCalendar(record:Pick<JobOffer,"annualWorkHours"|"annualWorkDays"|"workHoursPerDay">){
  const n=record.annualWorkHours,d=record.annualWorkDays;
  const hours=typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=8760?n:null;
  const days=typeof d==="number"&&Number.isInteger(d)&&d>=1&&d<=366?d:null;
  const hoursPerDay=isWorkHoursPerDay(record.workHoursPerDay)?record.workHoursPerDay:DEFAULT_HOURS_PER_DAY;
  const derivedDays=hours===null?null:Math.round(hours/hoursPerDay);
  const derivedHours=days===null?null:Math.round(days*hoursPerDay*100)/100;
  const estimatedDays=days===null&&derivedDays!==null&&derivedDays>=1&&derivedDays<=366;
  const estimatedHours=hours===null&&derivedHours!==null&&derivedHours<=8760;
  return {hours:estimatedHours?derivedHours:hours,days:estimatedDays?derivedDays:days,hoursPerDay,estimatedHours,estimatedDays};
}
