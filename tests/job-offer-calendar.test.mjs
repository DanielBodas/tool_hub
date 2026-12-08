import test from "node:test";
import assert from "node:assert/strict";
import {workCalendar} from "../src/modules/job-offer-evaluator/workCalendar.ts";
import {getDecisionMetrics} from "../src/modules/job-offer-evaluator/decisionMetrics.ts";
import {mealBenefit} from "../src/modules/job-offer-evaluator/offerBenefits.ts";
import {comparisonFuel} from "../src/modules/job-offer-evaluator/decisionComparison.ts";

test("calendar estimates in both directions and keeps manual inputs",()=>{
  assert.deepEqual(workCalendar({annualWorkHours:1685}),{hours:1685,days:211,hoursPerDay:8,estimatedHours:false,estimatedDays:true});
  assert.deepEqual(workCalendar({annualWorkDays:220,workHoursPerDay:7.5}),{hours:1650,days:220,hoursPerDay:7.5,estimatedHours:true,estimatedDays:false});
  assert.deepEqual(workCalendar({annualWorkHours:1685,annualWorkDays:220}),{hours:1685,days:220,hoursPerDay:8,estimatedHours:false,estimatedDays:false});
  assert.deepEqual(workCalendar({}),{hours:null,days:null,hoursPerDay:8,estimatedHours:false,estimatedDays:false});
  assert.equal(workCalendar({annualWorkHours:8000,workHoursPerDay:4}).days,null);
});
test("derived calendar flows into pay per hour, travel and estimated meal coverage",()=>{
  const base={workModality:"presencial",commuteMinutesRoundTrip:60,commuteKmOneWay:10,values:{c_salary_base:48000,meal_kind:1}};
  const byDays={...base,annualWorkDays:200};
  const byHours={...base,annualWorkHours:1600};
  assert.equal(getDecisionMetrics(byDays).fixedPerHour,30);
  assert.equal(getDecisionMetrics(byDays).estimatedHours,true);
  assert.equal(getDecisionMetrics(byHours).commuteHours,200);
  assert.equal(mealBenefit(byHours).annual,1600);
  assert.equal(mealBenefit(byHours).estimatedDays,true);
  assert.equal(comparisonFuel(byHours,{consumptionL100:5,priceEurL:2}),400);
});
