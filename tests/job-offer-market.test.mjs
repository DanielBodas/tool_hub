import test from "node:test";
import assert from "node:assert/strict";
import {applyMarketCurve,MARKET_ANCHORS,validMarketCurve} from "../src/modules/job-offer-evaluator/marketBenchmark.ts";
import { createDecisionPreset } from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import { scoreAt } from "../src/modules/job-offer-evaluator/scoreCurves.ts";

test("market upper reference does not saturate salaries near the move threshold",()=>{
  assert.equal(scoreAt(85000,MARKET_ANCHORS,"curve"),7);
  assert.equal(scoreAt(90000,MARKET_ANCHORS,"curve"),8);
  assert.equal(scoreAt(110000,MARKET_ANCHORS,"curve"),10);
});
test("applying updates only the annual fixed-salary curve",()=>{
  const {concepts}=createDecisionPreset(58000);
  const next=applyMarketCurve(concepts,MARKET_ANCHORS);
  assert.ok(next);
  assert.notDeepEqual(next[0].scorePoints,concepts[0].scorePoints);
  assert.deepEqual(next[0].scorePoints,MARKET_ANCHORS);
  assert.equal(next[0].weight,concepts[0].weight);
  assert.deepEqual(next.slice(1),concepts.slice(1));
  assert.equal(applyMarketCurve(concepts.map(c=>({...c,unit:"EUR_MONTH"})),MARKET_ANCHORS),null);
  assert.equal(validMarketCurve([{value:85000,score:8},{value:95000,score:6}]),false);
});
