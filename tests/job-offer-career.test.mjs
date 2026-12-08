import test from "node:test";
import assert from "node:assert/strict";
import {careerLevelForOffer,careerLevels} from "../src/modules/job-offer-evaluator/careerRubric.ts";
import {createDecisionPreset} from "../src/modules/job-offer-evaluator/decisionPreset.ts";

test("career outcomes have comparable anchors and never turn transversal coordination into direct reports",()=>{
  const {concepts}=createDecisionPreset();
  const get=id=>concepts.find(c=>c.id===id);
  assert.deepEqual(careerLevels(get("c_team_direct")).map(x=>[x.score,x.direct]),[[0,false],[3,false],[5,true],[8,true],[10,true]]);
  assert.deepEqual(careerLevels(get("c_career_alignment")).map(x=>x.score),[0,3,6,8,10]);
  assert.deepEqual(careerLevels(get("c_training")).map(x=>x.score),[0,5,6,8,10]);
  assert.equal(careerLevels({...get("c_career_alignment"),name:"Otro concepto"}),undefined);
  assert.equal(careerLevels({...get("c_career_alignment"),scoreMode:"both"}),undefined);
});

test("a saved transversal choice is distinct from an old numeric opinion",()=>{
  const team=createDecisionPreset().concepts.find(c=>c.id==="c_team_direct");
  const offer={personalScores:{c_team_direct:3},values:{career_evidence_c_team_direct:3,c_direct_reports_confirmed:false}};
  const level=careerLevelForOffer(team,offer);
  assert.equal(level.label,"Gestión transversal");
  assert.equal(level.direct,false);
  assert.equal(careerLevelForOffer(team,{...offer,values:{}}),undefined);
});
