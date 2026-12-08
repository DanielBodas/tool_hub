import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FUEL_SETTINGS, annualFuelCost, offerInputOwners, normalizeOfferConcept, isFuelSettings, readFuelSettings, conceptScore, evaluateJobOffers, objectiveValue } from '../src/modules/job-offer-evaluator/initialData.ts';
const group = {id:'wellbeing',name:'Bienestar',description:'',color:'emerald'};
const c={id:'vac',name:'Vacaciones',groupId:group.id,description:'',type:'weighted_score',unit:'DAYS_YEAR',weight:5,isPositive:true};
const offer={id:"fixture",title:"Puesto de prueba",company:"Empresa",workModality:"hibrido",officeDaysPerWeek:3,values:{vac:25},personalScores:{vac:9}};
test('fixed anchors and the same measured value allow a distinct personal assessment',()=>{
 const mixed={...c,scoreMode:'both',personalWeight:50,scoreZero:20,scoreTen:30};
 assert.equal(conceptScore(mixed,offer),7);
 assert.equal(conceptScore(mixed,{...offer,personalScores:{vac:3}}),4);
 assert.equal(conceptScore({...mixed,personalWeight:100},{...offer,values:{}}),9);
});
test('extras never alter base weights and absent extra gives no bonus',()=>{
 const bonus={...c,id:'bonus',scoreMode:'personal',optional:true,bonusPoints:4};
 const base=evaluateJobOffers([offer],[c],[group])[0];
 let [r]=evaluateJobOffers([offer],[c,bonus],[group]);
 assert.equal(r.missingOptional,1);assert.equal(r.missingRequired,0);assert.equal(r.compositeScore,50);assert.equal(r.finalScore,50);
 [r]=evaluateJobOffers([offer],[c,{...bonus,optional:false}],[group]);
 assert.equal(r.missingRequired,1);
 [r]=evaluateJobOffers([{...offer,personalScores:{bonus:0}}],[c,bonus],[group]);
 assert.equal(r.missingOptional,0);assert.equal(r.compositeScore,base.compositeScore);assert.equal(r.extraPoints,0);
 [r]=evaluateJobOffers([{...offer,personalScores:{bonus:7.5}}],[c,bonus],[group]);
 assert.equal(r.compositeScore,base.compositeScore);assert.equal(r.extraPoints,3);assert.equal(r.finalScore,53);
});

test('a group worth 20 points splits internal weights 6 + 4 into 12 and 8 points',()=>{
 const other={...group,id:'other',weight:80};
 const rest={...c,id:'rest',groupId:'other',weight:1,scoreMode:'personal'};
 const salary={...c,id:'salary',weight:6,scoreMode:'personal'};
 const holidays={...c,id:'holidays',weight:4,scoreMode:'personal'};
 const extra={...c,id:'gift',weight:10,optional:true,bonusPoints:5,scoreMode:'personal'};
 const input={...offer,personalScores:{salary:8,holidays:10,rest:7,gift:6}};
 const [r]=evaluateJobOffers([input],[salary,holidays,rest,extra],[{...group,weight:20},other]);
 const g=r.groupResults[0];
 assert.equal(g.baseMax,20);
 assert.deepEqual(g.criteria.map(y=>y.maxPoints),[12,8,5]);
 assert.ok(Math.abs(g.basePoints-17.6)<1e-10);
 assert.equal(g.extraPoints,3);assert.equal(r.compositeScore,73.6);assert.equal(r.finalScore,76.6);
});

test('a group with only extras has no base share; missing base keeps points provisional',()=>{
 const only={...group,id:'only',weight:90};
 const bonus={...c,id:'bonus',scoreMode:'personal',optional:true,groupId:only.id};
 const required={...c,id:'required',scoreMode:'personal',weight:5};
 const [r]=evaluateJobOffers([{...offer,personalScores:{bonus:10}}],[c,required,bonus],[group,only]);
 assert.equal(r.groupResults[1].baseMax,0);
 assert.equal(r.extraPoints,3);assert.equal(r.compositeScore,25);
});

test('a perfect base can exceed 100 with an extra, with rank by total',()=>{
 const bonus={...c,id:'bonus',scoreMode:'personal',optional:true,bonusPoints:4};
 const first={...offer,id:'first',values:{vac:30},personalScores:{bonus:10}};
 const second={...first,id:'second',personalScores:{}};
 const [a,b]=evaluateJobOffers([second,first],[c,bonus],[group]);
 assert.equal(a.offerId,'first'); assert.equal(a.compositeScore,100);assert.equal(a.finalScore,104);
 assert.equal(b.compositeScore,100);assert.equal(b.finalScore,100);
});

test('fuel plus opinion are scored separately, and unknown kilometres are not free',()=>{
 const fuel={...c,id:'drive',objectiveSource:'fuel',scoreMode:'both',scoreZero:1000,scoreTen:0};
 const car={...offer,commuteKmOneWay:10,annualWorkDays:200,workModality:'hibrido',officeDaysPerWeek:5,commuteFuelL100:5,fuelPriceEurL:2,personalScores:{drive:4}};
 const settings={consumptionL100:5,priceEurL:2};
 assert.equal(annualFuelCost(car),403);
 assert.equal(objectiveValue(fuel,car,settings),400);assert.equal(conceptScore(fuel,car,settings),5);
 assert.equal(annualFuelCost({...car,commuteFuelL100:99,fuelPriceEurL:10},settings),400);
 assert.equal(objectiveValue(fuel,{...car,commuteKmOneWay:undefined},settings),undefined);
 assert.equal(objectiveValue(fuel,{...car,commuteKmOneWay:undefined,workModality:'remoto'},settings),0);
 assert.equal(annualFuelCost({...car,officeDaysPerWeek:2},settings),160);
 assert.equal(annualFuelCost({...car,commuteKmOneWay:0},settings),0);
 assert.equal(annualFuelCost({...car,commuteKmOneWay:-1},settings),undefined);
 assert.equal(annualFuelCost(car,{...settings,priceEurL:0}),0);
 const [base]=evaluateJobOffers([car],[fuel],[group],settings);
 const [higher]=evaluateJobOffers([car],[fuel],[group],{...settings,priceEurL:3});
 assert.equal(base.totalMonetaryValue,-400);assert.equal(base.compositeScore,50);
 assert.equal(higher.totalMonetaryValue,-600);assert.equal(higher.compositeScore,40);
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

test('fuel settings accept finite numeric values and load old snapshots with shared defaults',()=>{
 assert.deepEqual(readFuelSettings(undefined),DEFAULT_FUEL_SETTINGS);
 assert.equal(isFuelSettings({consumptionL100:6,priceEurL:'1.55'}),false);
 assert.equal(isFuelSettings({consumptionL100:-1,priceEurL:1.55}),false);
 assert.equal(isFuelSettings({consumptionL100:6,priceEurL:NaN}),false);
 assert.equal(isFuelSettings({consumptionL100:0,priceEurL:0}),true);
});

test('one work pattern drives the telework score, fuel and legacy fallback',()=>{
 const telework={...c,id:'c_telework',unit:'DAYS_WEEK',scoreZero:0,scoreTen:5};
 const hybrid={...offer,workModality:'hibrido',officeDaysPerWeek:1,commuteKmOneWay:10,annualWorkDays:200,values:{c_telework:0}};
 const fuel={consumptionL100:5,priceEurL:2};
 assert.equal(objectiveValue(telework,hybrid),4);
 assert.equal(conceptScore(telework,hybrid),8);
 assert.equal(annualFuelCost(hybrid,fuel),80);
 assert.equal(objectiveValue(telework,{...hybrid,officeDaysPerWeek:undefined,values:{c_telework:3}}),3);
 assert.equal(objectiveValue(telework,{...hybrid,workModality:'remoto'}),5);
 assert.equal(annualFuelCost({...hybrid,workModality:'remoto'},fuel),0);
 assert.equal(objectiveValue(telework,{...hybrid,workModality:'presencial',values:{c_telework:5}}),0);
});

test('integrated inputs use the selected template once and retain a fallback',()=>{
 const telework={...c,id:'c_telework'}, commute={...c,id:'c_commute',unit:'MINUTES_DAY'};
 const fuel={...c,id:'gas',objectiveSource:'fuel'};
 const alternate={...fuel,id:'gas-alt'};
 assert.deepEqual(offerInputOwners([commute,telework,alternate,fuel]),{work:'c_telework',car:'c_commute'});
 assert.deepEqual(offerInputOwners([telework,commute]),{work:'c_telework',car:'c_commute'});
 assert.deepEqual(offerInputOwners([fuel]),{work:'gas',car:'gas'});
 assert.deepEqual(offerInputOwners([telework]),{work:'c_telework',car:undefined});
 assert.deepEqual(offerInputOwners([]),{work:undefined,car:undefined});
 assert.equal(objectiveValue(commute,{...offer,workModality:'remoto',values:{c_commute:30}}),0);
});

test('route distance and duration feed independent scores and only fuel affects money',()=>{
 const time={...c,id:'c_commute',unit:'MINUTES_DAY',type:'monetary_calculated',monetaryEquivalencePerUnit:-25};
 const alsoTime={...c,id:'time',objectiveSource:'commute_time',scoreZero:120,scoreTen:0};
 const fuel={...c,id:'gas',objectiveSource:'fuel',scoreZero:1000,scoreTen:0};
 const distance={...c,id:'distance',objectiveSource:'commute_distance',scoreZero:60,scoreTen:0};
 const settings={consumptionL100:5,priceEurL:2};
 const near={...offer,workModality:'presencial',annualWorkDays:200,commuteKmOneWay:10,commuteMinutesRoundTrip:120,values:{c_commute:45}};
 const quick={...near,commuteMinutesRoundTrip:30};
 assert.equal(objectiveValue(time,near,settings),120);
 assert.equal(objectiveValue(alsoTime,near,settings),120);
 assert.equal(objectiveValue(distance,near,settings),10);
 assert.equal(objectiveValue(time,{...near,commuteMinutesRoundTrip:undefined},settings),45);
 assert.equal(conceptScore(alsoTime,near,settings),0);assert.equal(conceptScore(alsoTime,quick,settings),7.5);
 assert.equal(annualFuelCost(near,settings),400);assert.equal(annualFuelCost(quick,settings),400);
 assert.equal(evaluateJobOffers([near],[time,fuel],[group],settings)[0].totalMonetaryValue,-400);
 assert.equal(evaluateJobOffers([quick],[time,fuel],[group],settings)[0].totalMonetaryValue,-400);
});

test('the legacy commute criterion survives without its duplicate field or missing unit',()=>{
 const old={...c,id:'c_commute',name:'Desplazamiento Diario (Minutos)',description:'Minutos de ida y vuelta al lugar de trabajo por día presencial',unit:'CUSTOM',customUnit:undefined,objectiveSource:'value',weight:7,scoreZero:120,scoreTen:20};
 const normalized=normalizeOfferConcept(old);
 assert.equal(normalized.id,old.id);assert.equal(normalized.name,'Trayecto al trabajo');assert.equal(normalized.description,'');
 assert.equal(normalized.unit,'MINUTES_DAY');assert.equal(normalized.objectiveSource,'commute_time');
 assert.equal(normalized.weight,7);assert.equal(normalized.scoreZero,120);assert.equal(normalized.scoreTen,20);
 assert.equal(objectiveValue(normalized,{...offer,workModality:'presencial',values:{c_commute:65}}),65);
 const ordinary=normalizeOfferConcept({...c,unit:'CUSTOM'});
 assert.equal(ordinary.objectiveSource,'value');assert.equal(ordinary.customUnit,undefined);
});

test("the old automatic telework estimate does not double-count savings or remove custom amounts",()=>{
 const legacy={...c,id:"c_telework",unit:"DAYS_WEEK",type:"monetary_calculated",monetaryEquivalencePerUnit:900};
 const input={...offer,officeDaysPerWeek:1,commuteKmOneWay:10,annualWorkDays:200};
 const settings={consumptionL100:5,priceEurL:2};
 const [result]=evaluateJobOffers([input],[normalizeOfferConcept(legacy)],[group],settings);
 assert.equal(result.totalMonetaryValue,-80);
 assert.equal(result.compositeScore,80);
 const [custom]=evaluateJobOffers([input],[normalizeOfferConcept({...legacy,monetaryEquivalencePerUnit:100})],[group],settings);
 assert.equal(custom.totalMonetaryValue,320);
});

test("distance without a work pattern does not imply five office days",()=>{
 assert.equal(annualFuelCost({...offer,officeDaysPerWeek:undefined,workModality:undefined,commuteKmOneWay:20}),undefined);
});

test("standard monthly and annual salary give the same base score",()=>{
 const pay={...c,id:"c_salary_base",unit:"EUR_YEAR"};
 assert.equal(conceptScore(pay,{...offer,values:{c_salary_base:54000}}),
   conceptScore({...pay,unit:"EUR_MONTH"},{...offer,values:{c_salary_base:4500}}));
});

test('hybrid peak interpolates between controls and can alternatively use thresholds',()=>{
 const t={...c,id:'c_telework',unit:'DAYS_WEEK',scoreFunction:'curve',scorePoints:[{value:5,score:5},{value:0,score:0},{value:3,score:10}]};
 const hybrid=n=>({...offer,officeDaysPerWeek:5-n});
 assert.equal(conceptScore(t,hybrid(0)),0);
 assert.equal(conceptScore(t,hybrid(3)),10);
 assert.equal(conceptScore(t,hybrid(4)),7.5);
 assert.equal(conceptScore(t,hybrid(5)),5);
 assert.equal(conceptScore({...t,scoreFunction:'steps'},hybrid(2)),0);
 assert.equal(conceptScore({...t,scoreFunction:'steps'},hybrid(4)),10);
 assert.equal(conceptScore({...t,scorePoints:[{value:3,score:5},{value:3,score:10}]},hybrid(3)),null);
});
test('a remote offer needs no route opinion, and a hybrid can weigh its journey separately',()=>{
 const trip={...c,id:'c_commute',unit:'MINUTES_DAY',scoreMode:'both',personalWeight:50,scoreZero:120,scoreTen:0};
 assert.equal(conceptScore(trip,{...offer,workModality:'remoto'}),10);
 assert.equal(conceptScore(trip,{...offer,commuteMinutesRoundTrip:60,personalScores:{c_commute:3}}),4);
 assert.equal(conceptScore(trip,{...offer,commuteMinutesRoundTrip:60}),null);
});
