import test from "node:test";
import assert from "node:assert/strict";
import {getDecisionMetrics, routeHoursPerWeek} from "../src/modules/job-offer-evaluator/decisionMetrics.ts";
import {conceptScore, DEFAULT_CONCEPTS, normalizeOfferConcept, objectiveValue, offerInputOwners, routeSourceUnit, scoreScale} from "../src/modules/job-offer-evaluator/initialData.ts";

const commute=DEFAULT_CONCEPTS.find(c=>c.id==="c_commute");
const hybrid={id:"weekly",title:"Puesto",company:"Empresa",workModality:"hibrido",officeDaysPerWeek:3,
  commuteMinutesRoundTrip:120,values:{}};
const weekly={...commute,objectiveSource:"commute_week",unit:"HOURS_WEEK",scoreMode:"objective"};

test("Weekly route uses round-trip minutes and actual on-site frequency",()=>{
  assert.equal(routeHoursPerWeek(hybrid),6);
  assert.equal(routeHoursPerWeek({...hybrid,officeDaysPerWeek:2}),4);
  assert.equal(routeHoursPerWeek({...hybrid,workModality:"presencial"}),10);
  assert.equal(routeHoursPerWeek({...hybrid,commuteMinutesRoundTrip:35,officeDaysPerWeek:1}),35/60);
  assert.equal(getDecisionMetrics(hybrid).commuteHoursWeek,6);
});

test("Weekly route distinguishes remote zero from missing frequency or trip",()=>{
  assert.equal(routeHoursPerWeek({...hybrid,workModality:"remoto",commuteMinutesRoundTrip:undefined}),0);
  assert.equal(routeHoursPerWeek({...hybrid,officeDaysPerWeek:0,commuteMinutesRoundTrip:undefined}),0);
  assert.equal(routeHoursPerWeek({...hybrid,officeDaysPerWeek:undefined}),null);
  assert.equal(routeHoursPerWeek({...hybrid,officeDaysPerWeek:6}),null);
  assert.equal(routeHoursPerWeek({...hybrid,commuteMinutesRoundTrip:undefined}),null);
  assert.equal(routeHoursPerWeek({...hybrid,commuteMinutesRoundTrip:0}),0);
  assert.equal(routeHoursPerWeek({...hybrid,commuteMinutesRoundTrip:undefined,officeDaysPerWeek:undefined,
    values:{c_commute:30,c_telework:3}}),1);
});

test("Weekly points use their own hours curve and leave the old daily source unchanged",()=>{
  assert.equal(routeSourceUnit.commute_week,"HOURS_WEEK");
  assert.deepEqual(scoreScale(weekly),[8,0]);
  assert.equal(objectiveValue(normalizeOfferConcept(weekly),hybrid),6);
  assert.equal(objectiveValue(commute,hybrid),120);
  assert.equal(objectiveValue(weekly,{...hybrid,officeDaysPerWeek:undefined}),undefined);
  assert.equal(conceptScore(weekly,{...hybrid,officeDaysPerWeek:undefined}),null);
  assert.equal(conceptScore({...weekly,scoreFunction:"curve",scorePoints:[{value:0,score:10},{value:4,score:5},{value:6,score:2},{value:8,score:0}]},hybrid),2);
  assert.deepEqual(offerInputOwners([{...weekly,id:"custom_weekly"}]),{work:"custom_weekly",car:"custom_weekly"});
});
