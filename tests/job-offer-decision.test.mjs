import test from "node:test";
import assert from "node:assert/strict";
import { getDecisionMetrics } from "../src/modules/job-offer-evaluator/decisionMetrics.ts";
import { conceptScore, calculateCommuteAnnualExpense, DEFAULT_CONCEPTS } from "../src/modules/job-offer-evaluator/initialData.ts";

const offer = {
  id: "sample", title: "Puesto de ejemplo", company: "Empresa de prueba", location: "",
  isCurrent: false, status: "received", workModality: "hibrido", officeDaysPerWeek: 3,
  annualWorkHours: 1800, annualWorkDays: 210, commuteKmOneWay: 10,
  values: { c_salary_base: 54000, c_bonus_annual: 6000, c_telework: 4, c_commute: 45, c_vacation: 24 },
};

test("Separates cash, annual hours and commute using entered workdays", () => {
  const d = getDecisionMetrics(offer);
  assert.equal(d.fixedPerHour, 30);
  assert.equal(d.cashTotal, 60000);
  assert.equal(d.commuteHours, 94.5);
  assert.equal(d.remote, 2);
  assert.equal(d.commuteUsesDefaultDays, false);
  assert.equal(calculateCommuteAnnualExpense(offer,{consumptionL100:5,priceEurL:2}), 252);
});

test("Distinguishes unknown values, zero bonus and fully remote", () => {
  const legacy = { ...offer, annualWorkHours: undefined, annualWorkDays: undefined,
    values: { c_salary_base: 54000, c_commute: 45 } };
  const d = getDecisionMetrics(legacy);
  assert.equal(d.cashTotal, null);
  assert.equal(d.fixedPerHour, null);
  assert.equal(d.commuteHours, 99);
  assert.equal(d.commuteUsesDefaultDays, true);
  assert.equal(getDecisionMetrics({ ...legacy, values: { ...legacy.values, c_bonus_annual: 0 } }).cashTotal, 54000);
  assert.equal(getDecisionMetrics({ ...legacy, workModality: "remoto", values: {} }).commuteHours, 0);
});

test("A longer commute cannot improve the default commute score", () => {
  const commute = {...DEFAULT_CONCEPTS.find((c) => c.id === "c_commute"),scoreMode:"objective"};
  assert.equal(conceptScore(commute,{...offer,commuteMinutesRoundTrip:0}), 10);
  assert.equal(conceptScore(commute,{...offer,commuteMinutesRoundTrip:45}), 5);
  assert.equal(conceptScore(commute,{...offer,commuteMinutesRoundTrip:120}), 0);
});

test("Only active compatible salary criteria appear in the summary, with monthly pay annualized", () => {
  const pay = DEFAULT_CONCEPTS.find(c => c.id === "c_salary_base");
  const monthly = {...offer, values:{...offer.values,c_salary_base:4500}};
  const d = getDecisionMetrics(monthly,[{...pay,unit:"EUR_MONTH"}]);
  assert.equal(d.fixed,54000);
  assert.equal(d.fixedPerHour,30);
  assert.equal(d.bonus,null);
  assert.equal(getDecisionMetrics(offer,[]).fixed,null);
  assert.equal(getDecisionMetrics(offer,[{...pay,unit:"DAYS_YEAR"}]).fixed,null);
  assert.equal(getDecisionMetrics(offer,[{...pay,scoreMode:"personal"}]).fixed,null);
});
