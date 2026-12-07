import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_OFFERS, conceptScore, evaluateJobOffers, objectiveValue } from '../src/modules/job-offer-evaluator/initialData.ts';
const group = {id:'wellbeing',name:'Bienestar',description:'',color:'emerald'};
const c={id:'vac',name:'Vacaciones',groupId:group.id,description:'',type:'weighted_score',unit:'DAYS_YEAR',weight:5,isPositive:true};
const offer={...DEFAULT_OFFERS[0],values:{vac:25},personalScores:{vac:9}};
test('fixed anchors and the same measured value allow a distinct personal assessment',()=>{
 const mixed={...c,scoreMode:'both',personalWeight:50,scoreZero:20,scoreTen:30};
 assert.equal(conceptScore(mixed,offer),7);
 assert.equal(conceptScore(mixed,{...offer,personalScores:{vac:3}}),4);
 assert.equal(conceptScore({...mixed,personalWeight:100},{...offer,values:{}}),9);
});
test('optional blanks omit weight, required blanks block ranking, and a real zero counts',()=>{
 const bonus={...c,id:'bonus',scoreMode:'personal',optional:true};
 let [r]=evaluateJobOffers([offer],[c,bonus],[group]);
 assert.equal(r.missingOptional,1);assert.equal(r.missingRequired,0);assert.equal(r.compositeScore,50);assert.equal(r.rank,1);
 [r]=evaluateJobOffers([offer],[c,{...bonus,optional:false}],[group]);
 assert.equal(r.missingRequired,1);assert.equal(r.rank,null);
 [r]=evaluateJobOffers([{...offer,personalScores:{bonus:0}}],[c,bonus],[group]);
 assert.equal(r.missingOptional,0);assert.equal(r.compositeScore,25);
});
test('fuel plus opinion are scored separately, and unknown kilometres are not free',()=>{
 const fuel={...c,id:'drive',objectiveSource:'fuel',scoreMode:'both',scoreZero:1000,scoreTen:0};
 const car={...offer,commuteKmOneWay:10,annualWorkDays:200,workModality:'hibrido',officeDaysPerWeek:5,commuteFuelL100:5,fuelPriceEurL:2,personalScores:{drive:4}};
 assert.equal(objectiveValue(fuel,car),400);assert.equal(conceptScore(fuel,car),5);
 assert.equal(objectiveValue(fuel,{...car,commuteKmOneWay:undefined}),undefined);
 assert.equal(objectiveValue(fuel,{...car,workModality:'remoto'}),0);
});
test('group weights apply to group averages, and adding a poor offer does not rebase scores',()=>{
 const other={...group,id:'other',weight:3};
 const a={...offer,personalScores:{growth:10}};
 const growth={...c,id:'growth',groupId:'other',scoreMode:'personal'};
 const [r]=evaluateJobOffers([a],[c,growth],[group,other]);
 assert.equal(r.compositeScore,87.5);
 const many=evaluateJobOffers([a,{...a,id:'another',values:{vac:20},personalScores:{growth:0}}],[c,growth],[group,other]);
 assert.equal(many.find(x=>x.offerId===a.id).compositeScore,87.5);
});
