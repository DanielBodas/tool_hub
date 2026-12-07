import test from "node:test";
import assert from "node:assert/strict";
import { annualMoney, asRating, compareMoney, summarizeWeights } from "../src/modules/job-offer-evaluator/weightedComparison.ts";

test("Annualizes monetary concepts and preserves missing vs zero values", () => {
  const food = { id: "food", unit: "EUR_MONTH" };
  assert.equal(annualMoney({ values: { food: 100 } }, food), 1200);
  assert.equal(annualMoney({ values: { food: 0 } }, food), 0);
  assert.equal(annualMoney({ values: {} }, food), null);
  assert.equal(annualMoney({ values: { food: 6 } }, { ...food, unit: "DAYS_WEEK" }), null);
  assert.equal(asRating("0"), 0);
  assert.equal(asRating(""), null);
  assert.equal(asRating("11"), null);
});

test("Money scores are relative and preserve the original euros", () => {
  assert.deepEqual(compareMoney([40000, 50000], true), [8, 10]);
  assert.deepEqual(compareMoney([300, 150], false), [5, 10]);
  assert.deepEqual(compareMoney([0, 0], true), [10, 10]);
  assert.deepEqual(compareMoney([null, 100], true), [null, null]);
});

test("Zero weight excludes a row and changing priorities can change the result", () => {
  const flex = { weight: 8, scores: [9, 3] };
  const growth = { weight: 2, scores: [4, 9] };
  assert.deepEqual(summarizeWeights([flex, growth]).scores, [80, 42]);
  assert.deepEqual(summarizeWeights([{ ...flex, weight: 0 }, growth]).scores, [40, 90]);
});

test("Scores use only paired data and report how much weight is missing", () => {
  const r = summarizeWeights([{ weight: 8, scores: [null, 9] }, { weight: 2, scores: [3, 0] }]);
  assert.deepEqual(r, { totalWeight: 10, comparedWeight: 2, scores: [30, 0] });
  assert.deepEqual(summarizeWeights([{ weight: 0, scores: [10, 0] }]).scores, [null, null]);
});
