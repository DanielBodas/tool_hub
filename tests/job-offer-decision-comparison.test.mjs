import test from "node:test";
import assert from "node:assert/strict";
import {baseScoreInterval,comparisonBenefits,comparisonOneOffs,comparisonFuel,preventsConclusion} from "../src/modules/job-offer-evaluator/decisionComparison.ts";

import {createDecisionPreset} from "../src/modules/job-offer-evaluator/decisionPreset.ts";
const fuel={consumptionL100:6,priceEurL:2};
const offer={values:{},workModality:"hibrido",commuteKmOneWay:10};
const concept=(id,unit,other={})=>({id,unit,...other});

test("The provisional base score only adds missing base criteria, not extras",()=>{
  const result={missingRequired:2,extraPoints:5,compositeScore:66,groupResults:[
    {basePoints:20,baseMax:30,criteria:[{maxPoints:5,points:null,isExtra:false},{maxPoints:5,points:null,isExtra:true}]},
    {basePoints:46,baseMax:70,criteria:[{maxPoints:17,points:null,isExtra:false}]},
  ]};
  assert.deepEqual(baseScoreInterval(result),{low:66,high:88});
  assert.equal(baseScoreInterval({...result,missingRequired:0}),null);
  assert.equal(baseScoreInterval(undefined),null);
});

test("Benefits stay separate, preserve known zero and annualize amounts, without valuing medical insurance as cash",()=>{
  const concepts=[concept("c_health","BOOLEAN"),concept("c_pension","EUR_YEAR"),concept("c_meal_vouchers","EUR_MONTH"),concept("c_transport","EUR_MONTH",{scoreMode:"personal"})];
  assert.deepEqual(comparisonBenefits({values:{c_health:false,c_pension:0,c_meal_vouchers:50,c_transport:99}},concepts),{health:false,pension:0,meal:600,transport:null});
  assert.deepEqual(comparisonBenefits(offer,concepts),{health:null,pension:null,meal:null,transport:null});
});

test("Fuel estimate distinguishes known zero and unknown schedule",()=>{
  assert.equal(comparisonFuel(offer,fuel),null);
  assert.equal(comparisonFuel({...offer,officeDaysPerWeek:3},fuel),317);
  assert.equal(comparisonFuel({...offer,workModality:"remoto",commuteKmOneWay:undefined},fuel),0);
  assert.equal(comparisonFuel({...offer,values:{c_telework:2},annualWorkDays:200},fuel),288);
});

test("A minimum unresolved or not met blocks a model conclusion",()=>{
  assert.equal(preventsConclusion(["reference","passes"]),false);
  assert.equal(preventsConclusion(["reference","not_configured"]),false);
  assert.equal(preventsConclusion(["reference","pending"]),true);
  assert.equal(preventsConclusion(["passes","fails"]),true);
});

test('one-off joining pay is visible only with the intended one-off unit',()=>{
  const {concepts}=createDecisionPreset();
  const entry={values:{c_sign_on:2500,c_training:1500}};
  assert.deepEqual(comparisonOneOffs(entry,concepts),{signOn:2500,training:1500});
  assert.equal(comparisonOneOffs(entry,concepts.filter(c=>c.id!=="c_sign_on")).signOn,null);
});
