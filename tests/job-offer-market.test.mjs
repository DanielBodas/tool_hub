import test from "node:test";
import assert from "node:assert/strict";
import {applyMarketCurve,MARKET_ANCHORS,refreshMarketDefault,validMarketCurve} from "../src/modules/job-offer-evaluator/marketBenchmark.ts";
import { createDecisionPreset } from "../src/modules/job-offer-evaluator/decisionPreset.ts";
import { scoreAt } from "../src/modules/job-offer-evaluator/scoreCurves.ts";

test("Madrid benchmark distinguishes lateral moves from meaningful increases",()=>{
  assert.equal(scoreAt(58000,MARKET_ANCHORS,"curve"),5);
  assert.equal(scoreAt(65000,MARKET_ANCHORS,"curve"),8);
  assert.equal(scoreAt(72000,MARKET_ANCHORS,"curve"),10);
});
test("only the unedited old benchmark refreshes",()=>{
  const {concepts}=createDecisionPreset();
  const old=applyMarketCurve(concepts,[{value:55000,score:0},{value:70000,score:4},{value:85000,score:7},{value:95000,score:9},{value:110000,score:10}]);
  assert.deepEqual(refreshMarketDefault(old)[0].scorePoints,MARKET_ANCHORS);
  old[0].scorePoints[2].score=6;
  assert.equal(refreshMarketDefault(old)[0],old[0]);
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
