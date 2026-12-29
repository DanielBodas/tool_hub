import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionPreset,createDecisionDemoOffers} from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import {DEFAULT_FUEL_SETTINGS,evaluateJobOffers} from "../src/modules/job-offer-evaluator/initialData.ts";
import {applicationFromDraft,opportunityDraft,validApplication,validSalaryRange,isClosedApplication,scoreBounds,salaryScenario,salaryImprovement,validSourceUrl,withScenarioSalary,activityDraft,closingActivityDraft,closureReasons,saveActivityDraft,currentApplicationStatus,allApplicationEvents,previewOpportunity,withPreviewExamples,PREVIEW_REFERENCE_ID,PREVIEW_CANDIDATE_ID} from "../src/modules/job-offer-evaluator/opportunity.ts";
import {isPendingEstimationPercent,readPendingEstimationPercent} from "../src/modules/job-offer-evaluator/salaryEstimation.ts";
const model={...createDecisionPreset(),fuel:DEFAULT_FUEL_SETTINGS,mealSaving:3,pendingEstimationPercent:70};
const [current,demo]=createDecisionDemoOffers();
const newOffer={...demo,id:"new",values:{},personalScores:{},annualBonusPercent:undefined,workModality:undefined,officeDaysPerWeek:undefined,commuteMinutesRoundTrip:undefined,commuteKmOneWay:undefined};
test("Registration does not require or generate manual salary ranges",()=>{
 const draft={...opportunityDraft(),history:[{status:"applied",date:"2026-12-25"}]};
 const {application,error}=applicationFromDraft(draft);
 assert.equal(error,undefined);
 assert.equal(application.advertisedSalary,undefined);
 assert.equal(application.targetSalary,undefined);
 assert.deepEqual(application.history,[{status:"applied",date:"2026-12-25"}]);
 assert.equal(validApplication(application),true);
 assert.equal(newOffer.values.c_salary_base,undefined);
});
test("Activities can be entered in any order, repeated, changed, and sorted chronologically",()=>{
 const initial=opportunityDraft(newOffer);
 const cancelled=saveActivityDraft({...initial,entry:{status:"cancelled",date:"2026-12-15",note:"Vacancy cancelled"}}).draft;
 const historical=saveActivityDraft({...cancelled,entry:{status:"technical_interview",date:"2026-12-05",note:"Hiring manager"}}).draft;
 const third=saveActivityDraft({...historical,entry:{status:"hr_interview",date:"2026-12-10",note:"Recruiter"}}).draft;
 const {application,status}=applicationFromDraft(third,newOffer);
 const closed={...newOffer,status,application};
 assert.equal(status,"cancelled");
 assert.equal(isClosedApplication(closed),true);
 assert.deepEqual(allApplicationEvents([closed]).map(x=>x.event.status),["cancelled","hr_interview","technical_interview"]);
 const fourth=saveActivityDraft({...third,entry:{status:"hr_interview",date:"2026-12-10",note:"Another interview"}}).draft;
 assert.equal(fourth.history.length,4);
 const updated=saveActivityDraft({...fourth,entry:{index:1,status:"technical_interview",date:"2026-12-06",note:"Revised"}}).draft;
 assert.equal(updated.history[1].date,"2026-12-06");
 assert.equal(updated.history.length,4);
 const reopened=applicationFromDraft({...updated,entry:{status:"contacted",date:"2026-12-16",note:"Reopened"}},closed);
 assert.equal(reopened.status,"contacted");
 assert.equal(isClosedApplication({...closed,...reopened}),false);
 assert.equal(isClosedApplication({...closed,isCurrent:true}),false);
});
test("Quick closure records every reason from any phase without mutating earlier activities",()=>{
 const active=previewOpportunity(demo);
 const draft=opportunityDraft(active);
 const previous=structuredClone(draft.history);
 for(const reason of closureReasons){
   const closed=applicationFromDraft({...draft,entry:{...closingActivityDraft(),status:reason.id,date:"2026-12-12",note:"Fin de proceso"}},active);
   assert.equal(closed.error,undefined);
   assert.equal(closed.status,reason.id);
   assert.equal(isClosedApplication({...active,...closed}),true);
   assert.deepEqual(closed.application.history.slice(0,-1),previous);
   assert.deepEqual(closed.application.history.at(-1),{status:reason.id,date:"2026-12-12",note:"Fin de proceso"});
 }
 assert.deepEqual(draft.history,previous);
 assert.match(saveActivityDraft({...draft,entry:{...closingActivityDraft(),status:"rejected",date:"2026-12-01"}}).error,/anterior/);
 assert.match(saveActivityDraft({...draft,entry:{...closingActivityDraft(),status:"hr_interview",date:"2026-12-25"}}).error,/motivo/);
 assert.match(saveActivityDraft({...draft,entry:closingActivityDraft()}).error,/tipo/);
});
test("Editing preserves legacy salary ranges and never invents activities",()=>{
 const legacy={...newOffer,status:"received",application:{sourceUrl:"https://example.com/old",description:"Old description",advertisedSalary:{min:70000,max:80000},targetSalary:{min:85000,max:95000}}};
 const changed=applicationFromDraft(opportunityDraft(legacy),legacy);
 assert.equal(changed.status,"received");
 assert.equal(changed.application.history,undefined);
 assert.equal(changed.application.sourceUrl,legacy.application.sourceUrl);
 assert.equal(changed.application.description,legacy.application.description);
 assert.deepEqual(changed.application.targetSalary,legacy.application.targetSalary);
 assert.deepEqual(changed.application.advertisedSalary,legacy.application.advertisedSalary);
 const sample=previewOpportunity(demo);
 assert.equal(currentApplicationStatus(sample),"hr_interview");
 assert.equal(sample.values.c_salary_base,undefined);
 assert.equal(sample.application.history.length,3);
 assert.equal(validApplication(sample.application),true);
 assert.ok(activityDraft().date);
});
test("Validation catches inverted ranges, nonfinite amounts, impossible dates and unsafe links",()=>{
 assert.equal(validSalaryRange({min:85000,max:80000}),false);
 assert.equal(validSalaryRange({min:Infinity}),false);
 assert.equal(validSalaryRange({min:0}),true);
 assert.equal(validSourceUrl("javascript:alert(1)"),false);
 assert.equal(validApplication({history:[{status:"cancelled",date:"2026-02-30"}]}),false);
 assert.equal(validApplication({history:[{status:"invented",date:"2026-12-01"}]}),false);
 assert.equal(validApplication({targetSalary:{min:95000,max:85000}}),false);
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
test("Base and extra bounds use only the unknown weight in each component",()=>{
 const baseKnown={conceptId:"base-known",isExtra:false,score10:46.54/70*10,maxPoints:70,points:46.54};
 const baseUnknown={conceptId:"base-unknown",isExtra:false,score10:null,maxPoints:30,points:null};
 const extraKnown={conceptId:"extra-known",isExtra:true,score10:0.7/3*10,maxPoints:3,points:0.7};
 const extraUnknown={conceptId:"extra-unknown",isExtra:true,score10:null,maxPoints:2,points:0};
 const ignored={conceptId:"unweighted",isExtra:true,score10:null,maxPoints:0,points:0};
 const result={groupResults:[{criteria:[baseKnown,baseUnknown,extraKnown,extraUnknown,ignored]}]};
 assert.deepEqual(scoreBounds(result),{low:47.24,high:79.24,total:105,coverage:70});
 assert.deepEqual(scoreBounds(result,"base"),{low:46.54,high:76.54,total:100,coverage:70});
 assert.deepEqual(scoreBounds(result,"extras"),{low:0.7,high:2.7,total:5,coverage:60});
 const evaluatedExtras={groupResults:[{criteria:[baseKnown,baseUnknown,extraKnown,{...extraUnknown,score10:0}]}]};
 assert.deepEqual(scoreBounds(evaluatedExtras,"extras"),{low:0.7,high:0.7,total:5,coverage:100});
 assert.equal(scoreBounds(evaluatedExtras,"base").high,76.54);
 const noExtras={groupResults:[{criteria:[baseKnown,baseUnknown]}]};
 assert.deepEqual(scoreBounds(noExtras,"extras"),{low:0,high:0,total:0,coverage:0});
});
test("Improvement is strict, not an arbitrary minimum salary",()=>{
 const equivalent={...current,id:"candidate",isCurrent:false,status:"saved"};
 const estimate=salaryImprovement(equivalent,current,model);
 assert.equal(estimate.currentDelta,0);
 assert.ok(estimate.bands[0].min>60000);
 assert.ok(estimate.bands[0].peakSalary>=estimate.bands[0].min);
 assert.ok(estimate.bands[0].minDelta>0);
 assert.ok(estimate.bands[0].peakDelta>=estimate.bands[0].minDelta);
 assert.equal(estimate.coverage,100);
 assert.equal(salaryImprovement(newOffer,undefined,model),null);
});
test("More preferred telework permits a lower salary, even without advertised pay",()=>{
 const reference={...current,officeDaysPerWeek:5,workModality:"presencial",values:{...current.values,c_telework:0}};
 const improved={...current,id:"candidate",isCurrent:false,status:"saved",values:{...current.values},officeDaysPerWeek:2,workModality:"hibrido"};
 delete improved.values.c_salary_base;
 const result=salaryImprovement(improved,reference,model);
 assert.ok(result.currentDelta>0);
 assert.ok(result.bands[0].min<60000);
 assert.equal(improved.values.c_salary_base,undefined);
 assert.equal(result.coverage,100);
});
test("Salary explanations reconcile with the actual weighted simulation and isolate telework gains",()=>{
 const ref={...current,officeDaysPerWeek:5,workModality:"presencial",values:{...current.values,c_telework:0}};
 const offer={...current,id:"candidate",isCurrent:false,officeDaysPerWeek:2,workModality:"hibrido",values:{...current.values,c_telework:3}};
 delete offer.values.c_salary_base;
 const estimate=salaryImprovement(offer,ref,model);
 const same=estimate.comparisonAt(estimate.currentSalary);
 assert.equal(same.delta,estimate.currentDelta);
 const salary=same.criteria.find(c=>c.conceptId==="c_salary_base");
 assert.equal(salary.currentPoints,salary.offerPoints);
 const telework=same.criteria.find(c=>c.conceptId==="c_telework");
 assert.ok(telework.offerPoints>telework.currentPoints);
 assert.ok(Math.abs(same.criteria.reduce((sum,c)=>sum+c.offerPoints,0)-same.offerPoints)<1e-8);
 assert.ok(Math.abs(same.criteria.reduce((sum,c)=>sum+c.currentPoints,0)-same.currentPoints)<1e-8);
 for(const band of estimate.bands){
   assert.equal(estimate.comparisonAt(band.min).delta,band.minDelta);
   assert.equal(estimate.comparisonAt(band.peakSalary).delta,band.peakDelta);
 }
 assert.equal(estimate.comparisonAt(-1),null);
 assert.equal(offer.values.c_salary_base,undefined);
 const onlySalary=salaryImprovement(newOffer,current,model).comparisonAt(60000);
 assert.deepEqual(onlySalary.criteria.map(c=>c.conceptId),["c_salary_base"]);
 assert.equal(onlySalary.delta,0);
});
test("Bonus percentage is recalculated in both the salary simulation and the visible explanation",()=>{
 const offer={...current,id:"candidate",isCurrent:false,annualBonusPercent:10};
 const estimate=salaryImprovement(offer,current,model);
 const compared=estimate.comparisonAt(80000);
 const simulated=evaluateJobOffers([withScenarioSalary(offer,model.concepts,80000)],model.concepts,model.groups,model.fuel,model.mealSaving)[0];
 const all=simulated.groupResults.flatMap(g=>g.criteria);
 for(const row of compared.criteria){
   assert.ok(Math.abs(row.offerPoints-all.find(c=>c.conceptId===row.conceptId).points)<1e-8);
 }
});
test("Missing data remain provisional, with only salary comparable if no conditions yet",()=>{
 const result=salaryImprovement(newOffer,current,model);
 assert.equal(result.comparableCount,1);
 assert.ok(result.coverage>0&&result.coverage<100);
 assert.equal(result.currentDelta,0);
 assert.ok(result.bands[0].min>60000);
});
test("Custom non-monotone salary scales return separate improving bands",()=>{
 const concepts=model.concepts.map(c=>c.id==="c_salary_base"?{...c,scoreFunction:"curve",scorePoints:[{value:0,score:0},{value:30000,score:10},{value:60000,score:0},{value:90000,score:10},{value:120000,score:0}]}:c);
 const reference={...newOffer,id:"ref",isCurrent:true,values:{c_salary_base:15000}};
 const result=salaryImprovement(newOffer,reference,{...model,concepts});
 assert.equal(result.bands.length,2);
 assert.ok(result.bands[0].max<result.bands[1].min);
 assert.ok(result.bands[0].peakSalary<result.bands[1].peakSalary);
});
test("No improving salary when current salary score is already maximal and other conditions are equivalent",()=>{
 const reference={...current,values:{...current.values,c_salary_base:200000}};
 const result=salaryImprovement({...reference,id:"candidate",isCurrent:false},reference,model);
 assert.deepEqual(result.bands,[]);
 assert.equal(result.currentDelta,0);
});
test("Scenario annualizes a monthly criterion and recomputes percent bonus",()=>{
 const monthly=model.concepts.map(c=>c.id==="c_salary_base"?{...c,unit:"EUR_MONTH"}:c);
 const scenario=withScenarioSalary({...newOffer,annualBonusPercent:10},monthly,84000);
 assert.equal(scenario.values.c_salary_base,7000);
 assert.equal(scenario.annualBonusPercent,10);
});


test("Adding a preview candidate to an existing reference-less workspace also creates a unique current job",()=>{
 const existing={...newOffer,title:"Existing offer",isCurrent:false};
 const result=withPreviewExamples([existing],current,demo,model.concepts);
 assert.equal(result.length,3);
 assert.deepEqual(result[0],existing);
 const reference=result.find(o=>o.isCurrent);
 assert.equal(reference.id,PREVIEW_REFERENCE_ID);
 assert.equal(reference.values.c_salary_base,60000);
 const candidate=result.find(o=>o.id===PREVIEW_CANDIDATE_ID);
 assert.equal(candidate.values.c_salary_base,undefined);
 const salary=salaryImprovement(candidate,reference,model);
 assert.ok(salary.bands.length>0&&salary.bands[0].minDelta>0);
 assert.deepEqual(withPreviewExamples(result,current,demo,model.concepts),result);
});
test("Adding a current example preserves a previously saved candidate and never overrides a current job",()=>{
 const existing=previewOpportunity(demo);
 const result=withPreviewExamples([existing],current,demo,model.concepts,false);
 assert.equal(result.length,2);
 assert.deepEqual(result[0],existing);
 const real={...current,id:"actual-real",title:"Real reference",values:{...current.values,c_salary_base:58000}};
 const preserved=withPreviewExamples([real,existing],current,demo,model.concepts);
 assert.deepEqual(preserved,[real,existing]);
 const oldSample={...result[1],isCurrent:false,status:"saved"};
 const newSample=withPreviewExamples([oldSample],current,demo,model.concepts,false);
 assert.equal(newSample.filter(o=>o.isCurrent).length,1);
 assert.notEqual(newSample[1].id,oldSample.id);
 assert.equal(newSample[0].isCurrent,false);
});
test("Preview current salaries honor monthly fixed and bonus units",()=>{
 const monthly=model.concepts.map(c=>["c_salary_base","c_bonus_annual"].includes(c.id)?{...c,unit:"EUR_MONTH"}:c);
 const [reference]=withPreviewExamples([],current,demo,monthly,false);
 assert.equal(reference.values.c_salary_base,5000);
 assert.equal(reference.values.c_bonus_annual,200);
});

test("Decision range improves the whole weighted score and seeks five points, not maximum salary",()=>{
 const candidate=previewOpportunity(demo);
 const result=salaryImprovement(candidate,current,model);
 assert.equal(result.decision.kind,"target");
 const band=result.decision.bands[0];
 assert.equal(band.min,66000);
 assert.equal(band.targetSalary,71000);
 assert.ok(band.targetDelta>=5);
 assert.ok(band.targetSalary<band.peakSalary);
 assert.ok(result.comparisonAt(band.min).delta>0);
 assert.ok(result.comparisonAt(band.min-1000).delta<=0);
 const comp=result.comparisonAt(band.targetSalary);
 assert.equal(comp.delta,band.targetDelta);
 assert.ok(Math.abs(comp.salaryDelta+comp.otherDelta-comp.delta)<0.11);
 assert.ok(comp.deltaMin<=comp.deltaMax);
 assert.equal(candidate.values.c_salary_base,undefined);
});

test("Existing personal minimums constrain the range, and incompatible requirements block it",()=>{
 const estimate=salaryImprovement(previewOpportunity(demo),current,model,{minFixedAnnual:85000});
 assert.equal(estimate.decision.kind,"target");
 assert.equal(estimate.decision.bands[0].min,85000);
 assert.equal(estimate.decision.bands[0].targetSalary,85000);
 assert.equal(estimate.bands[0].min,66000,"Theoretical score calculation remains independent");
 const blocked=salaryImprovement({...demo,values:{...demo.values,c_direct_reports_confirmed:false}},current,model,{requireDirectReports:true});
 assert.equal(blocked.decision.kind,"blocked");
 assert.equal(blocked.decision.bands.length,0);
 assert.deepEqual(blocked.decision.blockers.map(c=>c.id),["requireDirectReports"]);
 const pending=salaryImprovement({...demo,values:{...demo.values,c_direct_reports_confirmed:undefined}},current,model,{requireDirectReports:true});
 assert.equal(pending.decision.kind,"target");
 assert.ok(pending.decision.bands[0].pendingGates.some(c=>c.id==="requireDirectReports"));
});

test("No salary-only recommendation; unknown conditions and definite lack of improvement differ",()=>{
 const missing=salaryImprovement(newOffer,current,model);
 assert.equal(missing.decision.kind,"missing");
 assert.equal(missing.decision.conditionCount,0);
 const max={...current,values:{...current.values,c_salary_base:200000}};
 const same={...max,id:"new",isCurrent:false};
 const result=salaryImprovement(same,max,model);
 assert.equal(result.decision.kind,"not_worth");
 assert.equal(result.decision.bestDelta,0);
 const incomplete={...same,personalScores:{...same.personalScores,c_role_stability:undefined}};
 const uncertain=salaryImprovement(incomplete,max,model);
 assert.equal(uncertain.decision.kind,"uncertain");
 assert.ok(uncertain.decision.bestPossibleDelta>0);
 assert.equal(uncertain.decision.bands.length,0);
});

test("Better telework lowers target salary; a worse balance increases it",()=>{
 const onsite={...current,workModality:"presencial",officeDaysPerWeek:5,values:{...current.values,c_telework:0}};
 const hybrid={...onsite,id:"hybrid",isCurrent:false,workModality:"hibrido",officeDaysPerWeek:2};
 const better=salaryImprovement(hybrid,onsite,model);
 assert.ok(better.decision.bands[0].min<60000);
 const worse=salaryImprovement({...onsite,id:"onsite",isCurrent:false},{...hybrid,isCurrent:true},model);
 assert.ok(worse.decision.bands[0].min>60000);
 const min=better.decision.bands[0].min;
 const comparison=better.comparisonAt(min);
 assert.equal(comparison.delta,Math.round((comparison.offerGlobal-comparison.currentGlobal)*10)/10);
});

test("Interview guidance includes parity and remains visible without an offer salary or passing hard gates",()=>{
 const equivalent={...current,id:"candidate",isCurrent:false,values:{...current.values}};
 delete equivalent.values.c_salary_base;
 const same=salaryImprovement(equivalent,current,model);
 assert.equal(same.interview.bands[0].min,60000);
 assert.equal(same.interview.bands[0].minDelta,0);
 assert.ok(same.interview.bands[0].targetDelta>=5);
 const blocked=salaryImprovement(previewOpportunity(demo),current,model,{maxCommuteHoursPerWeek:4,minFixedAnnual:85000});
 assert.equal(blocked.decision.kind,"blocked");
 assert.equal(blocked.interview.bands[0].min,66000);
 assert.equal(blocked.interview.bands[0].targetSalary,72000);
 assert.ok(blocked.interview.bands[0].failedGates.some(c=>c.id==="maxCommuteHoursPerWeek"));
 assert.ok(blocked.interview.bands[0].failedGates.some(c=>c.id==="minFixedAnnual"));
 assert.equal(blocked.interviewComparisonAt(blocked.interview.bands[0].min).delta,blocked.interview.bands[0].minDelta);
 assert.ok(blocked.coverage<100);
 const onlySalary=salaryImprovement(newOffer,current,model);
 assert.equal(onlySalary.interview.bands.length,0,"With almost all conditions unknown, even the salary ceiling may not compensate the projected loss");
 assert.ok(onlySalary.interview.bestDelta<0&&onlySalary.interview.bestPossibleDelta>0);
 assert.equal(onlySalary.comparableCount,1);
});
test("A score plateau qualifies at parity; genuinely worse known conditions do not",()=>{
 const max={...current,values:{...current.values,c_salary_base:200000}};
 const same={...max,id:"new",isCurrent:false};
 const result=salaryImprovement(same,max,model);
 assert.equal(result.interview.bestDelta,0);
 assert.equal(result.interview.bands[0].minDelta,0);
 assert.equal(result.interview.bands[0].min,result.interview.bands[0].targetSalary);
 const betterReference={...max,workModality:"remoto",officeDaysPerWeek:0,values:{...max.values,c_telework:5}};
 const worse={...same,workModality:"presencial",officeDaysPerWeek:5,values:{...same.values,c_telework:0}};
 const impossible=salaryImprovement(worse,betterReference,model);
 assert.equal(impossible.coverage,100);
 assert.equal(impossible.interview.bands.length,0);
 assert.ok(impossible.interview.bestDelta<0);
});


test("Interview range compares global totals with pending contributions at 70% of the current role, even when a worst-case band exists",()=>{
 const candidate=previewOpportunity(demo);
 const before=structuredClone(candidate);
 const result=salaryImprovement(candidate,current,model);
 assert.equal(result.interview.basis,"estimated");
 assert.equal(result.interview.referenceScore,68.9);
 const band=result.interview.bands[0];
 assert.deepEqual([band.min,band.minScore,band.targetSalary,band.targetScore],[66000,69.3,72000,74.4]);
 assert.ok(result.interviewComparisonAt(band.min-1000).offerGlobal<result.interview.referenceScore);
 for(let salary=band.min;salary<=band.targetSalary;salary+=1000){
   const actual=evaluateJobOffers([withScenarioSalary(candidate,model.concepts,salary)],model.concepts,model.groups,model.fuel,model.mealSaving)[0];
   const actualRows=actual.groupResults.flatMap(g=>g.criteria);
   const comparison=result.interviewComparisonAt(salary);
   assert.ok(comparison.offerGlobal>=comparison.currentGlobal);
   assert.ok(comparison.deltaMin<=comparison.delta&&comparison.delta<=comparison.deltaMax);
   for(const row of comparison.criteria){
     const scored=actualRows.find(c=>c.conceptId===row.conceptId);
     if(row.offerPending){
       assert.equal(scored.score10,null);
       assert.ok(Math.abs(row.offerPoints-row.currentPoints*0.7)<1e-8);
     }else assert.ok(Math.abs(row.offerPoints-scored.points)<1e-8,"Known values and percentage bonus keep their actual scores");
   }
   const stability=comparison.criteria.find(c=>c.conceptId==="c_role_stability");
   assert.equal(stability.offerPending,true);
   assert.equal(stability.currentPoints,1.5);
   assert.equal(stability.offerPoints,1.05);
   assert.deepEqual(comparison.offerTotal,scoreBounds(actual),"The provisional estimate must not become the real score");
 }
 assert.ok(band.targetDelta>=5);
 assert.equal(result.interviewComparisonAt(band.min).delta,band.minDelta);
 assert.equal(result.interviewComparisonAt(band.targetSalary).delta,band.targetDelta);
 assert.deepEqual(candidate,before,"No values are saved by the simulation");
});

test("An almost empty offer is not assumed to be equally good; the best simulated salary may not compensate",()=>{
 const result=salaryImprovement(newOffer,current,model);
 assert.equal(result.interview.basis,"estimated");
 assert.equal(result.interview.referenceScore,68.9);
 assert.equal(result.interview.bands.length,0);
 assert.ok(result.interview.bestDelta<0&&result.interview.bestPossibleDelta>0);
 const comparison=result.interviewComparisonAt(60000);
 assert.equal(comparison.currentGlobal,68.9);
 assert.ok(comparison.offerGlobal<comparison.currentGlobal);
 assert.ok(comparison.criteria.length>result.comparableCount);
 assert.ok(comparison.criteria.some(row=>row.offerPending&&row.offerPoints<row.currentPoints&&row.offerPoints>0));
 assert.ok(comparison.criteria.some(row=>row.offerPending&&row.currentPoints===0&&row.offerPoints===0));
 assert.ok(comparison.deltaMin<comparison.delta&&comparison.delta<comparison.deltaMax,"The estimate remains provisional");
 assert.equal(newOffer.values.c_salary_base,undefined);
});

test("Missing stability costs points, and confirmed criteria replace the projection even at zero",()=>{
 const reference={...current,personalScores:{...current.personalScores,c_role_stability:10,c_career_alignment:10}};
 const equivalent={...reference,id:"candidate",isCurrent:false,values:{...reference.values},personalScores:{...reference.personalScores}};
 const pending={...equivalent,personalScores:{...equivalent.personalScores,c_role_stability:undefined,c_career_alignment:undefined}};
 // The career rubric needs matching evidence as well as a personal score, but
 // its pending value is still projected from the scored reference.
 const same=salaryImprovement(equivalent,reference,model);
 const projected=salaryImprovement(pending,reference,model);
 const row=projected.interviewComparisonAt(60000).criteria.find(c=>c.conceptId==="c_role_stability");
 assert.equal(row.currentPoints/row.maxPoints*10,10);
 assert.equal(row.offerPoints/row.maxPoints*10,7);
 assert.ok(projected.interview.bands[0].min>same.interview.bands[0].min);
 const confirmed={...pending,personalScores:{...pending.personalScores,c_role_stability:0,c_career_alignment:0}};
 const known=salaryImprovement(confirmed,reference,model);
 const actual=known.interviewComparisonAt(60000).criteria.find(c=>c.conceptId==="c_role_stability");
 assert.equal(actual.offerPoints,0);
 assert.equal(actual.offerPending,false);
 assert.ok(known.interview.bands[0].min>=projected.interview.bands[0].min);
});

test("Both jobs pending: estimate base reference at 5/10, offer at 3.5/10; do not invent extra benefits",()=>{
 const reference={...current,values:{...current.values,c_health:undefined,c_pension:undefined},personalScores:{...current.personalScores,c_role_stability:undefined,c_line_manager:undefined}};
 const candidate={...reference,id:"candidate",isCurrent:false,values:{...reference.values,c_pension:3000},personalScores:{...reference.personalScores,c_line_manager:8}};
 const result=salaryImprovement(candidate,reference,model);
 assert.equal(result.interview.basis,"estimated");
 assert.equal(result.interview.referenceComplete,false);
 const rows=result.interviewComparisonAt(60000).criteria;
 const stability=rows.find(c=>c.conceptId==="c_role_stability");
 assert.ok(stability.currentPending&&stability.offerPending);
 assert.equal(stability.currentPoints/stability.maxPoints*10,5);
 assert.equal(stability.offerPoints/stability.maxPoints*10,3.5);
 const health=rows.find(c=>c.conceptId==="c_health");
 assert.ok(health.currentPending&&health.offerPending);
 assert.equal(health.currentPoints,0);
 assert.equal(health.offerPoints,0);
 const pension=rows.find(c=>c.conceptId==="c_pension");
 assert.ok(pension.currentPending&&!pension.offerPending);
 assert.equal(pension.currentPoints,pension.offerPoints);
 const manager=rows.find(c=>c.conceptId==="c_line_manager");
 assert.ok(manager.currentPending&&!manager.offerPending);
 assert.equal(manager.currentPoints,manager.offerPoints);
});

test("Pending estimate defaults to 50% and validates a configurable whole percentage",()=>{
 for(const value of [undefined,null,-1,101,50.5,"50",NaN,Infinity]){
   assert.equal(isPendingEstimationPercent(value),false);
   assert.equal(readPendingEstimationPercent(value),50);
 }
 for(const value of [0,25,50,70,100]){
   assert.equal(isPendingEstimationPercent(value),true);
   assert.equal(readPendingEstimationPercent(value),value);
 }
 const {pendingEstimationPercent:_,...defaultModel}=model;
 const candidate=previewOpportunity(demo);
 const snapshot=structuredClone(candidate);
 const original=salaryImprovement(candidate,current,defaultModel);
 assert.equal(original.interview.pendingEstimationPercent,50);
 const baseline=original.interviewComparisonAt(60000);
 let lastMin=Infinity;
 for(const percent of [0,25,50,70,100]){
   const estimate=salaryImprovement(candidate,current,{...model,pendingEstimationPercent:percent});
   assert.equal(estimate.interview.pendingEstimationPercent,percent);
   const comparison=estimate.interviewComparisonAt(60000);
   const stability=comparison.criteria.find(r=>r.conceptId==="c_role_stability");
   assert.equal(stability.offerPending,true);
   assert.ok(Math.abs(stability.offerPoints-stability.currentPoints*percent/100)<1e-8);
   assert.deepEqual(comparison.criteria.filter(r=>!r.offerPending),baseline.criteria.filter(r=>!r.offerPending));
   assert.deepEqual(comparison.offerTotal,baseline.offerTotal);
   assert.deepEqual(comparison.currentTotal,baseline.currentTotal);
   const minimum=estimate.interview.bands[0]?.min??Infinity;
   assert.ok(minimum<=lastMin,"Higher estimates should not require more salary");
   lastMin=minimum;
 }
 assert.deepEqual(candidate,snapshot);
 const unknownCurrent={...current,personalScores:{...current.personalScores,c_role_stability:undefined}};
 const pending=salaryImprovement(candidate,unknownCurrent,defaultModel).interviewComparisonAt(60000).criteria.find(r=>r.conceptId==="c_role_stability");
 assert.ok(pending.currentPending&&pending.offerPending);
 assert.equal(pending.currentPoints/pending.maxPoints*10,5);
 assert.equal(pending.offerPoints/pending.maxPoints*10,2.5);
});

test("A mixed commute criterion keeps the entered time or opinion at 100%; only the missing share is estimated",()=>{
 const ref={...current,workModality:"hibrido",officeDaysPerWeek:2,commuteMinutesRoundTrip:60,personalScores:{...current.personalScores,c_commute:8}};
 // 2h/week in current: objective 8/10. 4h/week in offer: objective 5/10.
 const objectiveOnly={...demo,workModality:"hibrido",officeDaysPerWeek:2,commuteMinutesRoundTrip:120,personalScores:{...demo.personalScores,c_commute:undefined}};
 const opinionOnly={...objectiveOnly,commuteMinutesRoundTrip:undefined,personalScores:{...demo.personalScores,c_commute:10}};
 const knownZero={...opinionOnly,personalScores:{...opinionOnly.personalScores,c_commute:0}};
 const completelyKnown={...objectiveOnly,personalScores:{...demo.personalScores,c_commute:4}};
 const original=structuredClone([objectiveOnly,opinionOnly,knownZero,completelyKnown]);
 const rowAt=(offer,percent)=>salaryImprovement(offer,ref,{...model,pendingEstimationPercent:percent}).interviewComparisonAt(60000).criteria.find(r=>r.conceptId==="c_commute");
 const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} ≠ ${expected}`);
 for(const [offer,known,missing] of [[objectiveOnly,5*.75,8*.25],[opinionOnly,10*.25,8*.75],[knownZero,0,8*.75]]){
   const evaluated=evaluateJobOffers([offer],model.concepts,model.groups,model.fuel,model.mealSaving)[0];
   const item=evaluated.groupResults.flatMap(g=>g.criteria).find(c=>c.conceptId==="c_commute");
   assert.equal(item.score10,null);
   close(item.knownPoints,known/10*item.maxPoints);
   for(const percent of [0,50,100]){
     const row=rowAt(offer,percent);
     assert.equal(row.offerPending,true);
     close(row.offerKnownPoints,known/10*row.maxPoints);
     close(row.offerPoints,(known+missing*percent/100)/10*row.maxPoints);
   }
 }
 for(const percent of [0,50,100]){
   const row=rowAt(completelyKnown,percent);
   assert.equal(row.offerPending,false);
   close(row.offerPoints,(5*.75+4*.25)/10*row.maxPoints);
 }
 assert.deepEqual([objectiveOnly,opinionOnly,knownZero,completelyKnown],original);
 const partial=evaluateJobOffers([objectiveOnly],model.concepts,model.groups,model.fuel,model.mealSaving)[0];
 const withoutRoute=evaluateJobOffers([{...objectiveOnly,commuteMinutesRoundTrip:undefined}],model.concepts,model.groups,model.fuel,model.mealSaving)[0];
 assert.ok(scoreBounds(partial).low>scoreBounds(withoutRoute).low);
 assert.ok(partial.groupResults.find(g=>g.groupId==="g_flexibility").basePoints>withoutRoute.groupResults.find(g=>g.groupId==="g_flexibility").basePoints);
 assert.ok(scoreBounds(partial).coverage>scoreBounds(withoutRoute).coverage);
 assert.ok(scoreBounds(partial).high<scoreBounds(withoutRoute).high);
 const refIncomplete={...ref,personalScores:{...ref.personalScores,c_commute:undefined}};
 const comparison=salaryImprovement(opinionOnly,refIncomplete,{...model,pendingEstimationPercent:50}).interviewComparisonAt(60000);
 const row=comparison.criteria.find(r=>r.conceptId==="c_commute");
 close(row.currentPoints,(8*.75+10*.25)/10*row.maxPoints);
 close(row.offerPoints,(8*.75*.5+10*.25)/10*row.maxPoints);
});
