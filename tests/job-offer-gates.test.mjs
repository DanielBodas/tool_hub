import test from "node:test";
import assert from "node:assert/strict";
import {
  DIRECT_REPORTS_CONFIRMED,EMPTY_DECISION_GATES,evaluateDecisionGates,readDecisionGates,suggestedDecisionGates,
} from "../src/modules/job-offer-evaluator/decisionGates.ts";

const annual={id:"c_salary_base",name:"Fijo",unit:"EUR_YEAR",objectiveSource:"value"};
const monthly={...annual,unit:"EUR_MONTH"};
const hybrid={id:"hybrid",isCurrent:false,workModality:"hibrido",officeDaysPerWeek:3,
  commuteMinutesRoundTrip:80,values:{c_salary_base:60000,[DIRECT_REPORTS_CONFIRMED]:true}};
const all={minFixedAnnual:60000,maxCommuteMinutesOneWay:40,maxCommuteHoursPerWeek:4,requireDirectReports:true};
const status=(offer,concepts,rules)=>evaluateDecisionGates(offer,concepts,rules).state;

test("no limits are assumed; the current role is always a reference",()=>{
  assert.deepEqual(evaluateDecisionGates(hybrid,[annual],EMPTY_DECISION_GATES),{state:"not_configured",checks:[]});
  assert.deepEqual(evaluateDecisionGates({...hybrid,isCurrent:true,values:{}},[annual],all),{state:"reference",checks:[]});
});
test("thresholds include equality; monthly gross is annualized without the bonus",()=>{
  assert.equal(status(hybrid,[annual],all),"passes");
  assert.equal(status({...hybrid,values:{...hybrid.values,c_salary_base:5000}},[monthly],all),"passes");
  assert.equal(status({...hybrid,values:{...hybrid.values,c_salary_base:59999,c_bonus_annual:5000}},[annual],all),"fails");
});
test("one-way and weekly limits are independent, with remote counted as zero",()=>{
  assert.deepEqual(evaluateDecisionGates(hybrid,[annual],{maxCommuteMinutesOneWay:39,maxCommuteHoursPerWeek:4}).checks.map(r=>r.state),["fails","passes"]);
  assert.deepEqual(evaluateDecisionGates(hybrid,[annual],{maxCommuteMinutesOneWay:40,maxCommuteHoursPerWeek:3.99}).checks.map(r=>r.state),["passes","fails"]);
  assert.equal(status({...hybrid,workModality:"remoto",commuteMinutesRoundTrip:undefined},[annual],{maxCommuteMinutesOneWay:0,maxCommuteHoursPerWeek:0}),"passes");
});
test("evidence can be unknown; a confirmed mismatch takes priority over pending checks",()=>{
  const uncertain={...hybrid,officeDaysPerWeek:undefined,values:{c_team_direct:10}};
  const result=evaluateDecisionGates(uncertain,[annual],all);
  assert.equal(result.state,"pending");
  assert.deepEqual(result.checks.map(r=>[r.id,r.state]),[
    ["minFixedAnnual","pending"],["maxCommuteMinutesOneWay","passes"],["maxCommuteHoursPerWeek","pending"],["requireDirectReports","pending"],
  ]);
  assert.equal(status({...uncertain,values:{[DIRECT_REPORTS_CONFIRMED]:false}},[annual],all),"fails");
  assert.equal(status({...uncertain,values:{[DIRECT_REPORTS_CONFIRMED]:1}},[annual],{requireDirectReports:true}),"pending");
});
test("persisted settings are validated without promoting malformed data to filters",()=>{
  assert.deepEqual(readDecisionGates({
    minFixedAnnual:"60000",maxCommuteMinutesOneWay:0,maxCommuteHoursPerWeek:Infinity,requireDirectReports:"true",
  }),{maxCommuteMinutesOneWay:0});
  assert.deepEqual(readDecisionGates(null),{});
  assert.deepEqual(readDecisionGates({minFixedAnnual:-1,maxCommuteMinutesOneWay:721,maxCommuteHoursPerWeek:121,requireDirectReports:true}),{requireDirectReports:true});
});

test("the suggested floors balance the current salary and time, without requiring people management",()=>{
  assert.deepEqual(suggestedDecisionGates(58000),{minFixedAnnual:65000,maxCommuteMinutesOneWay:45,maxCommuteHoursPerWeek:4});
  assert.equal(suggestedDecisionGates(65000).minFixedAnnual,75000);
  assert.equal(suggestedDecisionGates(null).minFixedAnnual,65000);
  assert.deepEqual(EMPTY_DECISION_GATES,{});
});
