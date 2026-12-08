import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { request } from "@playwright/test";

// Local integration test only. Requires the built-in local mock and a fresh disposable database.
const db=process.env.JOB_OFFER_EVALUATOR_DB_NAME;
const pin=process.env.JOB_OFFER_EVALUATOR_TEST_PIN;
assert.match(db??"",/^migration-qa-\d+$/);
assert.ok(pin);
const file=`tmp/mock_db_${db}_workspace_v2.json`;
const fixture={
  _id:"comparison-workspace",revision:"synthetic-v2",fuel:{priceEurL:1.75,consumptionL100:6},
  groups:[{id:"g_direct",name:"Anterior",color:"blue",weight:100}],
  concepts:[
    {id:"c_salary_base",name:"Fijo mensual",groupId:"g_direct",unit:"EUR_MONTH",type:"monetary_direct",weight:1,isPositive:true},
    {id:"c_commute",name:"Trayecto diario",groupId:"g_direct",unit:"MINUTES_DAY",type:"weighted_score",weight:1,isPositive:false},
  ],
  offers:[{id:"synthetic-migration-offer",title:"Puesto anterior de prueba",company:"Empresa ficticia",
    workModality:"hibrido",isCurrent:true,status:"current",values:{c_salary_base:5000,c_telework:3,c_commute:80},
    personalScores:{c_environment:8},commuteKmOneWay:12}],
};
const original=JSON.stringify([fixture],null,2);
await mkdir("tmp",{recursive:true});
await writeFile(file,original,{flag:"wx"});
const context=await request.newContext({baseURL:"http://127.0.0.1:4300"});
const endpoint="/api/job-offer-evaluator";
try{
  const auth=await context.post("/api/auth/unlock",{data:{pin,type:"tool",toolId:"job-offer-evaluator"}});
  assert.equal(auth.status(),200);
  const headers={Cookie:auth.headersArray().find(h=>h.name.toLowerCase()==="set-cookie").value.split(";")[0]};
  const initial=await context.get(endpoint,{headers});
  assert.equal(initial.status(),200);
  const current=await initial.json();
  assert.equal(current.revision,null);
  assert.equal(current.offers[0].values.c_salary_base,60000);
  assert.equal(current.offers[0].title,fixture.offers[0].title);
  assert.equal(current.offers[0].personalScores.c_environment,undefined);
  assert.equal(current.offers[0].commuteMinutesRoundTrip,80);
  assert.equal(current.fuel.priceEurL,fixture.fuel.priceEurL);
  assert.deepEqual(current.gates,{minFixedAnnual:70000,maxCommuteMinutesOneWay:45,maxCommuteHoursPerWeek:4,conceptRules:{c_salary_base:null,c_commute:null}});
  assert.equal(await readFile(file,"utf8"),original,"Loading must not write migration data");
  const save=await context.post(endpoint,{headers,data:{...current,type:"full_sync",
    offers:current.offers.map(offer=>({...offer,title:"Cambio en versión final"})),
    gates:{maxCommuteHoursPerWeek:5},
  }});
  assert.equal(save.status(),200);
  const saved=await (await context.get(endpoint,{headers})).json();
  assert.equal(saved.offers[0].title,"Cambio en versión final");
  assert.deepEqual(saved.gates,{maxCommuteHoursPerWeek:5,conceptRules:{c_commute:null}});
  const docs=JSON.parse(await readFile(file,"utf8"));
  assert.deepEqual(docs.find(doc=>doc._id==="comparison-workspace"),fixture);
  assert.equal(docs.find(doc=>doc._id==="decision-workspace").revision,saved.revision);
  const oldDecision=docs.find(doc=>doc._id==="decision-workspace");
  delete oldDecision.teamClimateIntroduced;
  oldDecision.concepts=oldDecision.concepts.filter(c=>c.id!=="c_team_climate");
  const originalDecision=JSON.stringify(docs,null,2);
  await writeFile(file,originalDecision);
  const updated=await (await context.get(endpoint,{headers})).json();
  assert.equal(updated.concepts.find(c=>c.id==="c_team_climate")?.groupId,"g_environment");
  assert.equal(updated.offers[0].personalScores.c_team_climate,undefined);
  assert.equal(await readFile(file,"utf8"),originalDecision,"Opening an existing workspace must not write new data");
  const remove=await context.post(endpoint,{headers,data:{...updated,type:"full_sync",
    concepts:updated.concepts.filter(c=>c.id!=="c_team_climate"),
  }});
  assert.equal(remove.status(),200);
  const afterRemoval=await (await context.get(endpoint,{headers})).json();
  assert.equal(afterRemoval.concepts.some(c=>c.id==="c_team_climate"),false,"Do not recreate an explicitly removed criterion");

  console.log("PASS: copy-on-first-save, compatible legacy data, full persistence, original snapshot unchanged");
}finally{
  await context.dispose();
}
