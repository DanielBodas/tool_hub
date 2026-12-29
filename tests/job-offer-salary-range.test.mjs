import test from "node:test";
import assert from "node:assert/strict";
import {readSalaryDraft,salaryDraftFor,isFixedSalaryRange,activeFixedSalaryRange} from "../src/modules/job-offer-evaluator/fixedSalaryRange.ts";
import {annualBonusAmount} from "../src/modules/job-offer-evaluator/bonusAmount.ts";
import {evaluateDecisionGates} from "../src/modules/job-offer-evaluator/decisionGates.ts";
import {withScenarioSalary} from "../src/modules/job-offer-evaluator/opportunity.ts";
import {createDecisionPreset} from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import {evaluateJobOffers} from "../src/modules/job-offer-evaluator/initialData.ts";

const {concepts,groups}=createDecisionPreset();
const annual=concepts.find(c=>c.id==="c_salary_base");
const monthly={...annual,unit:"EUR_MONTH"};
const rangeDraft={mode:"range",amount:"",min:"60000",max:"72000"};
const offer={id:"range",isCurrent:false,values:{c_salary_base:60000},fixedSalaryRange:{min:60000,max:72000},annualBonusPercent:10};

test("a range preserves both endpoints and scores the lower endpoint; fixed pay stays independent",()=>{
  assert.deepEqual(readSalaryDraft(rangeDraft,annual),{value:60000,range:{min:60000,max:72000}});
  assert.deepEqual(readSalaryDraft({...rangeDraft,mode:"fixed",amount:"68000"},annual),{value:68000});
  assert.deepEqual(salaryDraftFor(offer,annual),rangeDraft);
  assert.deepEqual(salaryDraftFor({...offer,fixedSalaryRange:undefined},annual),{mode:"fixed",amount:"60000",min:"",max:""});
  assert.equal(annualBonusAmount(offer,concepts),6000);
  assert.deepEqual(evaluateJobOffers([offer],concepts,groups),evaluateJobOffers([{...offer,fixedSalaryRange:undefined}],concepts,groups));
});

test("incomplete, inverted and invalid ranges never become scored fixed salaries",()=>{
  for(const [min,max] of [["","72000"],["60000",""],["70000","60000"],["-1","5"],["NaN","100"],["1","Infinity"]]){
    const result=readSalaryDraft({...rangeDraft,min,max},annual);
    assert.ok(result.error);
    assert.equal(result.value,undefined);
  }
  assert.deepEqual(readSalaryDraft({...rangeDraft,min:"",max:""},annual),{});
  assert.ok(!isFixedSalaryRange({min:60000}));
  assert.ok(!isFixedSalaryRange({min:72000,max:60000}));
  assert.equal(activeFixedSalaryRange({...offer,values:{c_salary_base:65000}},concepts),undefined);
});

test("monthly configured salary is stored in annual endpoints and reopens in the same unit",()=>{
  const monthlyDraft={...rangeDraft,min:"5000",max:"6000"};
  const result=readSalaryDraft(monthlyDraft,monthly);
  assert.deepEqual(result,{value:5000,range:{min:60000,max:72000}});
  const monthlyOffer={...offer,values:{c_salary_base:5000}};
  assert.deepEqual(salaryDraftFor(monthlyOffer,monthly),monthlyDraft);
  assert.deepEqual(activeFixedSalaryRange(monthlyOffer,[monthly]),offer.fixedSalaryRange);
});

test("the salary minimum is pending when an announced range straddles the personal minimum",()=>{
  for(const [limit,state] of [[60000,"passes"],[65000,"pending"],[72000,"pending"],[72001,"fails"]]){
    assert.equal(evaluateDecisionGates(offer,concepts,{minFixedAnnual:limit}).state,state);
  }
  const scenario=withScenarioSalary(offer,concepts,68000);
  assert.equal(scenario.fixedSalaryRange,undefined);
  assert.equal(evaluateDecisionGates(scenario,concepts,{minFixedAnnual:65000}).state,"passes");
});
