import test from "node:test";
import assert from "node:assert/strict";
import {getDecisionMetrics} from "../src/modules/job-offer-evaluator/decisionMetrics.ts";
import {annualBonusAmount} from "../src/modules/job-offer-evaluator/bonusAmount.ts";
import {DEFAULT_CONCEPTS,DEFAULT_GROUPS,evaluateJobOffers,conceptScore,objectiveValue} from "../src/modules/job-offer-evaluator/initialData.ts";

const bonus=DEFAULT_CONCEPTS.find(c=>c.id==="c_bonus_annual");
const offer={id:"test",values:{c_salary_base:60_000,c_bonus_annual:2500},workModality:"remoto"};
const percent={...offer,annualBonusPercent:10};

test("a legacy cash entry remains valid and a % supersedes rather than doubles it",()=>{
  assert.equal(annualBonusAmount(offer,DEFAULT_CONCEPTS),2500);
  assert.equal(annualBonusAmount(percent,DEFAULT_CONCEPTS),6000);
  assert.equal(getDecisionMetrics(percent,DEFAULT_CONCEPTS).cashTotal,66_000);
  assert.equal(evaluateJobOffers([percent],DEFAULT_CONCEPTS,DEFAULT_GROUPS)[0].totalMonetaryValue,66_000);
  assert.equal(objectiveValue(bonus,percent),6000);
  assert.equal(conceptScore(bonus,percent),6);
});

test("gross salary changes automatically re-evaluate the bonus, including monthly templates",()=>{
  const monthly=DEFAULT_CONCEPTS.map(c=>c.id==="c_salary_base"||c.id===bonus.id?{...c,unit:"EUR_MONTH"}:c);
  const monthlyBonus=monthly.find(c=>c.id===bonus.id);
  const updated={...percent,values:{c_salary_base:4000}};
  assert.equal(annualBonusAmount(updated,monthly),4800);
  assert.equal(getDecisionMetrics(updated,monthly).cashTotal,52_800);
  assert.equal(objectiveValue(monthlyBonus,updated,undefined,monthly),400);
  assert.equal(evaluateJobOffers([updated],monthly,DEFAULT_GROUPS)[0].totalMonetaryValue,52_800);
});

test("blank percent or missing gross salary is unknown, while zero percent is known",()=>{
  assert.equal(annualBonusAmount({...offer,annualBonusPercent:null},DEFAULT_CONCEPTS),null);
  const missing={...percent,values:{c_bonus_annual:1000}};
  assert.equal(annualBonusAmount(missing,DEFAULT_CONCEPTS),null);
  assert.equal(getDecisionMetrics(missing,DEFAULT_CONCEPTS).cashTotal,null);
  assert.equal(objectiveValue(bonus,missing),undefined);
  assert.equal(annualBonusAmount({...percent,annualBonusPercent:0},DEFAULT_CONCEPTS),0);
});
