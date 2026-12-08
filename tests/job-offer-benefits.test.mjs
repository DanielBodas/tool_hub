import test from "node:test";
import assert from "node:assert/strict";
import {benefitNumbers,equityBenefit,mealBenefit,mealFields,validateBenefitValues} from "../src/modules/job-offer-evaluator/offerBenefits.ts";
import {evaluateJobOffers,objectiveValue} from "../src/modules/job-offer-evaluator/initialData.ts";
import {createDecisionPreset} from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import {getDecisionMetrics} from "../src/modules/job-offer-evaluator/decisionMetrics.ts";
const {concepts,groups}=createDecisionPreset();
const meal=concepts.find(c=>c.id==="c_meal_vouchers");
const offer={id:"test",values:{c_salary_base:59000,c_bonus_annual:2500}};

test("meal coverage and vouchers share an annual value, not their format",()=>{
  const cafeteria={...offer,values:{...offer.values,meal_kind:1,meal_days:150,meal_saving:9}};
  const vouchers={...offer,values:{...offer.values,meal_kind:2,meal_face:1200,meal_used:1000}};
  const quoted={...offer,values:{...offer.values,meal_kind:2,meal_face:1200}};
  assert.equal(mealBenefit(cafeteria.values,meal).annual,1350);
  assert.equal(mealBenefit(vouchers.values,meal).annual,1000);
  assert.equal(mealBenefit(quoted.values,meal).face,1200);
  assert.equal(mealBenefit(quoted.values,meal).annual,null);
  assert.equal(objectiveValue(meal,cafeteria),112.5);
  assert.equal(objectiveValue(meal,{...offer,values:{meal_kind:0}}),0);
  assert.equal(objectiveValue(meal,{...offer,values:{c_meal_vouchers:70}}),70);
  const [before]=evaluateJobOffers([offer],concepts,groups);
  const [after]=evaluateJobOffers([cafeteria],concepts,groups);
  assert.equal(before.compositeScore,after.compositeScore);
  assert.ok(after.extraPoints>before.extraPoints);
  assert.equal(getDecisionMetrics(cafeteria,concepts).cashTotal,61500);
});

test("employer advantage is separate from the employee investment and never changes pay or points",()=>{
  const plan={...offer,values:{...offer.values,equity_kind:1,equity_investment:2000,equity_employer_value:400}};
  assert.deepEqual(equityBenefit(plan.values),{kind:"available",annual:400,investment:2000});
  assert.equal(equityBenefit({equity_kind:1,equity_investment:2000}).annual,null);
  assert.deepEqual(getDecisionMetrics(plan,concepts),getDecisionMetrics(offer,concepts));
  assert.deepEqual(evaluateJobOffers([plan],concepts,groups),evaluateJobOffers([offer],concepts,groups));
});

test("rejects fractional meal days, invalid categories and spending beyond the credit",()=>{
  assert.equal(validateBenefitValues({meal_kind:1,meal_days:2.5}),false);
  assert.equal(validateBenefitValues({meal_kind:2,meal_face:800,meal_used:900}),false);
  assert.equal(validateBenefitValues({equity_kind:2}),false);
  assert.equal(validateBenefitValues({meal_kind:2,meal_face:1200,meal_used:0}),true);
  assert.equal(benefitNumbers[mealFields.days].max,366);
});
