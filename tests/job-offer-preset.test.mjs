import test from "node:test";
import assert from "node:assert/strict";
import {createDecisionPreset,createDecisionDemoOffers,copyOffersForDecisionPreset} from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import {ALIGNMENT_ID,TRAINING_ID,upgradeDevelopmentDefaults} from "../src/modules/job-offer-evaluator/developmentRubric.ts";
import {TEAM_CLIMATE, addTeamClimateDefault} from "../src/modules/job-offer-evaluator/teamClimate.ts";
import {DEFAULT_CONCEPTS,evaluateJobOffers,templateWeights} from "../src/modules/job-offer-evaluator/initialData.ts";

test("the preset has thirteen base criteria, caps extras at five and derives the reference anchors",()=>{
  const {groups,concepts}=createDecisionPreset(60000);
  assert.deepEqual(groups.map(g=>g.weight),[30,30,25,15]);
  assert.equal(concepts.filter(c=>!c.optional&&c.weight>0).length,13);
  assert.equal(concepts.filter(c=>c.optional).reduce((n,c)=>n+c.bonusPoints,0),5);
  assert.equal(concepts.find(c=>c.id==="c_health").monetaryEquivalencePerUnit,undefined);
  assert.equal(concepts.find(c=>c.id==="c_vacation").monetaryEquivalencePerUnit,undefined);
  assert.deepEqual(concepts.find(c=>c.id==="c_salary_base").scorePoints.map(p=>p.value),[54000,60000,69000,78000]);
  assert.equal(createDecisionPreset(72000).concepts[0].scorePoints[1].value,72000);
  const caps=Object.fromEntries(templateWeights(concepts,groups).flatMap(g=>g.criteria.map(({concept,maxPoints})=>[concept.id,maxPoints])));
  assert.deepEqual([caps.c_commute,caps.c_telework,caps.c_schedule_flex,caps.c_vacation],[10,7.5,7.5,5]);
  assert.deepEqual([caps.c_team_direct,caps.c_role_autonomy,caps[ALIGNMENT_ID]],[25*4/15,5,10]);
  assert.deepEqual([caps.c_line_manager,caps.c_workload,caps.c_role_stability,caps[TEAM_CLIMATE]],[5.625,3.75,1.875,3.75]);
  assert.deepEqual([caps[TRAINING_ID],caps.c_sign_on],[25*2/15,0]);
});

test("copies safe fields, annualizes monthly salary/bonus, and doesn't guess new subjective ratings",()=>{
 const before=DEFAULT_CONCEPTS.map(c=>c.id==="c_salary_base"||c.id==="c_bonus_annual"
   ?{...c,unit:"EUR_MONTH"}:c.id==="c_commute"?{...c,unit:"MINUTES_DAY",objectiveSource:"commute_time"}:c);
 const offer={
   ...createDecisionDemoOffers()[0], commuteMinutesRoundTrip:undefined,
   values:{c_salary_base:5000,c_bonus_annual:250,c_commute:80,c_vacation:22,c_growth:9,c_environment:8,c_health:true,c_telework:3},
   personalScores:{c_commute:7,c_growth:8,c_environment:8},
 };
 const [copy]=copyOffersForDecisionPreset([offer],before);
 assert.equal(copy.values.c_salary_base,60000);
 assert.equal(copy.values.c_bonus_annual,3000);
 assert.equal(copy.commuteMinutesRoundTrip,80);
 assert.equal(copy.values.c_vacation,22);
 assert.equal(copy.values.c_growth,undefined);
 assert.equal(copy.values.c_environment,undefined);
 assert.equal(copy.values.c_health,undefined);
 assert.equal(copy.values.c_telework,3);
 assert.deepEqual(copy.personalScores,{});
 assert.equal(offer.values.c_salary_base,5000);
 assert.equal(offer.personalScores.c_commute,7);
 assert.notEqual(copy.values,offer.values);
 assert.notEqual(copy.personalScores,offer.personalScores);
 const [percent]=copyOffersForDecisionPreset([{...offer,annualBonusPercent:12}],before);
 assert.equal(percent.annualBonusPercent,12);
 assert.equal(percent.values.c_bonus_annual,undefined);
 const incompatible=before.map(c=>c.id==="c_commute"?{...c,objectiveSource:"commute_distance",unit:"KM"}:c.id==="c_salary_base"?{...c,unit:"DAYS_YEAR"}:c);
 const [unusable]=copyOffersForDecisionPreset([{...offer,annualBonusPercent:12}],incompatible);
 assert.equal(unusable.values.c_salary_base,undefined);
 assert.equal(unusable.commuteMinutesRoundTrip,undefined);
 assert.equal(unusable.annualBonusPercent,undefined);
});

test("the two fictional roles have complete scores and visibly trade time against salary",()=>{
 const {groups,concepts}=createDecisionPreset();
 const demo=createDecisionDemoOffers();
 const scores=evaluateJobOffers(demo,concepts,groups);
 assert.equal(scores.length,2);
 assert.ok(scores.every(s=>s.missingRequired===0&&s.finalScore!==null));
 const current=scores.find(s=>s.offerId==="decision-demo-current");
 const offer=scores.find(s=>s.offerId==="decision-demo-offer");
 assert.ok(current.groupResults[0].basePoints<offer.groupResults[0].basePoints);
 assert.ok(current.groupResults[1].basePoints>offer.groupResults[1].basePoints);
});


test("adds the missing climate criterion once without overwriting existing weights or personal ratings",()=>{
 const {groups,concepts}=createDecisionPreset();
 const previous=concepts.filter(c=>c.id!==TEAM_CLIMATE);
 const updated=addTeamClimateDefault(previous,groups);
 assert.equal(updated.find(c=>c.id===TEAM_CLIMATE).groupId,"g_environment");
 assert.deepEqual(updated.slice(0,-1),previous);
 assert.equal(addTeamClimateDefault(updated,groups),updated);
 assert.equal(addTeamClimateDefault(previous,groups,true),previous);
 const custom=[...previous,{...concepts.find(c=>c.id===TEAM_CLIMATE),id:"custom_clima",name:"Clima laboral",weight:7}];
 assert.equal(addTeamClimateDefault(custom,groups),custom);
 const [offer]=createDecisionDemoOffers();
 const {c_team_climate:ignored,...personalScores}=offer.personalScores;
 void ignored;
 const [result]=evaluateJobOffers([{...offer,personalScores}],updated,groups);
 const criterion=result.groupResults.flatMap(g=>g.criteria).find(c=>c.conceptId===TEAM_CLIMATE);
 assert.equal(criterion.score10,null);
 assert.equal(criterion.points,null);
 assert.equal(result.missingRequired,1);
});


test("upgrade separates access, budget and professional alignment without inventing evidence",()=>{
 const {groups,concepts}=createDecisionPreset();
 const old=concepts.map(c=>c.id===ALIGNMENT_ID?{...c,id:"c_growth",name:"Trayectoria hacia producto, IA o datos",weight:3}:c.id===TRAINING_ID?{...c,name:"Presupuesto de formación",unit:"EUR_YEAR",scoreMode:"objective",weight:0}:c);
 const upgraded=upgradeDevelopmentDefaults(old);
 assert.equal(upgraded.find(c=>c.id===TRAINING_ID).weight,2);
 assert.equal(upgraded.find(c=>c.id===ALIGNMENT_ID).weight,6);
 const [offer]=createDecisionDemoOffers();
 const legacy={...offer,values:{...offer.values,c_training:1800},personalScores:{c_growth:8}};
 const [result]=evaluateJobOffers([legacy],upgraded,groups);
 const bits=result.groupResults.flatMap(g=>g.criteria);
 assert.equal(bits.find(c=>c.conceptId===TRAINING_ID).score10,null);
 assert.equal(bits.find(c=>c.conceptId===ALIGNMENT_ID).score10,null);
 const [copy]=copyOffersForDecisionPreset([legacy],old);
 assert.equal(copy.values.c_training,1800);
 assert.equal(copy.personalScores[ALIGNMENT_ID],undefined);
});
