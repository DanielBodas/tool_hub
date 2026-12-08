import test from "node:test";
import assert from "node:assert/strict";
import {careerLevels} from "../src/modules/job-offer-evaluator/careerRubric.ts";
import {createDecisionPreset} from "../src/modules/job-offer-evaluator/decisionPreset.ts";

test("career outcomes have comparable anchors and never turn transversal coordination into direct reports",()=>{
  const {concepts}=createDecisionPreset();
  const get=id=>concepts.find(c=>c.id===id);
  assert.deepEqual(careerLevels(get("c_team_direct")).map(x=>[x.score,x.direct]),[[0,false],[5,true],[8,true],[10,true]]);
  assert.deepEqual(careerLevels(get("c_growth")).map(x=>x.score),[0,3,6,8,10]);
  assert.equal(careerLevels({...get("c_growth"),name:"Otro concepto"}),undefined);
  assert.equal(careerLevels({...get("c_growth"),scoreMode:"both"}),undefined);
});
