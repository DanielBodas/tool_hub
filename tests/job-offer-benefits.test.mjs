import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_MEAL_SAVING,equityBenefit,isMealSaving,mealBenefit,readMealSaving,validateBenefitValues} from "../src/modules/job-offer-evaluator/offerBenefits.ts";
import {evaluateJobOffers,objectiveValue} from "../src/modules/job-offer-evaluator/initialData.ts";
import {createDecisionPreset} from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import {getDecisionMetrics} from "../src/modules/job-offer-evaluator/decisionMetrics.ts";
const {concepts,groups}=createDecisionPreset();
const meal=concepts.find(c=>c.id==="c_meal_vouchers");
const offer={id:"test",values:{c_salary_base:59000,c_bonus_annual:2500}};

test("meal coverage and vouchers share an annual value, not their format",()=>{
  const cafeteria={...offer,annualWorkDays:150,values:{...offer.values,meal_kind:1,meal_days:200,meal_saving:99}};
  const vouchers={...offer,values:{...offer.values,meal_kind:2,meal_face:1200,meal_used:1000}};
  const quoted={...offer,values:{...offer.values,meal_kind:2,meal_face:1200}};
  assert.equal(mealBenefit(cafeteria,meal).annual,1200);
  assert.equal(mealBenefit(vouchers,meal).annual,1000);
  assert.equal(mealBenefit(quoted,meal).face,1200);
  assert.equal(mealBenefit(quoted,meal).annual,null);
  assert.equal(objectiveValue(meal,cafeteria),100);
  assert.equal(objectiveValue(meal,{...offer,values:{meal_kind:0}}),0);
  assert.equal(objectiveValue(meal,{...offer,values:{c_meal_vouchers:70}}),70);
  const [before]=evaluateJobOffers([offer],concepts,groups);
  const [after]=evaluateJobOffers([cafeteria],concepts,groups);
  assert.equal(before.compositeScore,after.compositeScore);
  assert.ok(after.extraPoints>before.extraPoints);
  assert.equal(getDecisionMetrics(cafeteria,concepts).cashTotal,61500);
  assert.equal(mealBenefit(cafeteria,meal,9).annual,1350);
  assert.equal(mealBenefit({...cafeteria,annualWorkDays:180},meal,9).annual,1620);
  assert.equal(mealBenefit(cafeteria,meal,0).annual,0);
  assert.equal(mealBenefit(vouchers,meal,9).annual,1000);
  assert.equal(mealBenefit({...cafeteria,annualWorkDays:undefined},meal).annual,null);
  assert.equal(mealBenefit({...cafeteria,annualWorkDays:150.5},meal).annual,null);
  assert.ok(evaluateJobOffers([cafeteria],concepts,groups,undefined,12)[0].extraPoints>after.extraPoints);
  assert.equal(readMealSaving(undefined),DEFAULT_MEAL_SAVING);
  assert.equal(isMealSaving(8.5),true);
  assert.equal(isMealSaving(-1),false);
  assert.equal(isMealSaving("8"),false);
});

test("employer advantage is separate from the employee investment and never changes pay or points",()=>{
  const plan={...offer,values:{...offer.values,equity_kind:1,equity_investment:2000,equity_employer_value:400}};
  assert.deepEqual(equityBenefit(plan.values),{kind:"available",annual:400,investment:2000});
  assert.equal(equityBenefit({equity_kind:1,equity_investment:2000}).annual,null);
  assert.deepEqual(getDecisionMetrics(plan,concepts),getDecisionMetrics(offer,concepts));
  assert.deepEqual(evaluateJobOffers([plan],concepts,groups),evaluateJobOffers([offer],concepts,groups));
});

test("rejects invalid categories and spending beyond the credit",()=>{
  assert.equal(validateBenefitValues({meal_kind:2,meal_face:800,meal_used:900}),false);
  assert.equal(validateBenefitValues({equity_kind:2}),false);
  assert.equal(validateBenefitValues({meal_kind:2,meal_face:1200,meal_used:0}),true);
});
