import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionPreset,createDecisionDemoOffers} from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import {DEFAULT_FUEL_SETTINGS,evaluateJobOffers} from "../src/modules/job-offer-evaluator/initialData.ts";
import {applicationFromDraft,opportunityDraft,validApplication,validSalaryRange,isClosedApplication,scoreBounds,salaryScenario,salaryParity,validSourceUrl,withScenarioSalary} from "../src/modules/job-offer-evaluator/opportunity.ts";
const model={...createDecisionPreset(),fuel:DEFAULT_FUEL_SETTINGS,mealSaving:3};
const [current,demo]=createDecisionDemoOffers();
const newOffer={...demo,id:"new",values:{},personalScores:{},annualBonusPercent:undefined,workModality:undefined,officeDaysPerWeek:undefined,commuteMinutesRoundTrip:undefined,commuteKmOneWay:undefined};
test("Registration keeps advertised and desired salaries separate, without confirming a salary",()=>{
 const draft={...opportunityDraft(),status:"applied",date:"2026-12-25",advertisedMin:"70000",advertisedMax:"80000",targetMin:"85000",targetMax:"95000",description:"Job posting",sourceUrl:"https://example.com/job"};
 const {application,error}=applicationFromDraft(draft);
 assert.equal(error,undefined);
 assert.deepEqual(application.advertisedSalary,{min:70000,max:80000});
 assert.deepEqual(application.targetSalary,{min:85000,max:95000});
 assert.deepEqual(application.history,[{status:"applied",date:"2026-12-25"}]);
 assert.equal(validApplication(application),true);
 assert.equal(newOffer.values.c_salary_base,undefined);
});
test("Status changes are durable, and closing or reopening keeps earlier history",()=>{
 const first=applicationFromDraft({...opportunityDraft(),status:"applied",date:"2026-12-01"}).application;
 const applied={...newOffer,status:"applied",application:first};
 const changed=applicationFromDraft({...opportunityDraft(applied),status:"hr_interview",date:"2026-12-05",eventNote:"Recruiter"},applied).application;
 const interviewing={...applied,status:"hr_interview",application:changed};
 const ordinaryEdit=applicationFromDraft({...opportunityDraft(interviewing),description:"More conditions"},interviewing).application;
 assert.equal(ordinaryEdit.history.length,2);
 const cancellation=applicationFromDraft({...opportunityDraft(interviewing),status:"cancelled",date:"2026-12-10",eventNote:"Vacancy cancelled"},interviewing).application;
 const cancelled={...interviewing,status:"cancelled",application:cancellation};
 assert.equal(isClosedApplication(cancelled),true);
 assert.deepEqual(cancellation.history.map(e=>e.status),["applied","hr_interview","cancelled"]);
 assert.equal(isClosedApplication({...cancelled,status:"applied"}),false);
 assert.equal(isClosedApplication({...cancelled,isCurrent:true}),false);
});
test("Validation catches inverted ranges, nonfinite amounts, impossible dates and unsafe links",()=>{
 assert.equal(validSalaryRange({min:85000,max:80000}),false);
 assert.equal(validSalaryRange({min:Infinity}),false);
 assert.equal(validSalaryRange({min:0}),true);
 assert.equal(validSourceUrl("javascript:alert(1)"),false);
 assert.equal(validApplication({history:[{status:"cancelled",date:"2026-02-30"}]}),false);
 assert.equal(validApplication({history:[{status:"invented",date:"2026-12-01"}]}),false);
 const invalid=applicationFromDraft({...opportunityDraft(),targetMin:"95000",targetMax:"85000"});
 assert.ok(invalid.error);
});
test("Unknown conditions produce score bounds, not guessed points; salary scenarios are nonmutating",()=>{
 const actual=evaluateJobOffers([newOffer],model.concepts,model.groups,model.fuel,model.mealSaving)[0];
 const b=scoreBounds(actual);
 assert.equal(b.low,0);
 assert.equal(b.coverage,0);
 assert.equal(b.high,b.total);
 const scenario=salaryScenario(newOffer,75000,model);
 assert.ok(scenario.low>0&&scenario.coverage>0&&scenario.high<=scenario.total);
 assert.equal(newOffer.values.c_salary_base,undefined);
 assert.ok(salaryScenario(newOffer,85000,model).low>=scenario.low);
});
test("Parity uses saved annual salary and configured minimum; insufficient data are not a recommendation",()=>{
 const equivalent={...current,id:"candidate",isCurrent:false,status:"saved"};
 const parity=salaryParity(equivalent,current,model,{minFixedAnnual:65000});
 assert.equal(parity.salary,65000);
 assert.equal(parity.insufficient,false);
 assert.equal(salaryParity(newOffer,current,model,{}).insufficient,true);
 assert.equal(salaryParity(newOffer,undefined,model,{}),null);
});
test("Scenario annualizes a monthly criterion and recomputes percent bonus",()=>{
 const monthly=model.concepts.map(c=>c.id==="c_salary_base"?{...c,unit:"EUR_MONTH"}:c);
 const scenario=withScenarioSalary({...newOffer,annualBonusPercent:10},monthly,84000);
 assert.equal(scenario.values.c_salary_base,7000);
 assert.equal(scenario.annualBonusPercent,10);
});
