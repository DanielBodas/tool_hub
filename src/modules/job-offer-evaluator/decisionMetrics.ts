import type { JobOffer } from "./types";

export function readAmount(value: unknown, max = Infinity): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max
    ? value
    : null;
}

export function getDecisionMetrics(offer: JobOffer) {
  const values = offer.values ?? {};
  const fixed = readAmount(values.c_salary_base);
  const bonus = readAmount(values.c_bonus_annual);
  const annualHours = readAmount(offer.annualWorkHours, 8760) || null;
  const annualDays = readAmount(offer.annualWorkDays, 366) || null;
  const vacation = readAmount(values.c_vacation, 366);
  const office = offer.workModality === "remoto"
    ? 0
    : offer.workModality === "presencial"
      ? 5
      : readAmount(offer.officeDaysPerWeek, 5);
  const oldTelework = readAmount(values.c_telework, 5);
  const remote = office === null ? oldTelework : 5 - office;
  const officeDays = office ?? (remote === null ? null : 5 - remote);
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
