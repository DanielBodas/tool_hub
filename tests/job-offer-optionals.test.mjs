import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, result, scoreConcept, annual } from '../src/modules/job-offer-evaluator/workbench-model.mjs';

test('a blank required concept is pending; a blank optional merely omits its weight', () => {
  const s = seed(), offer = s.offers[0], growth = s.concepts[3];
  delete offer.v[growth.id];
  assert.equal(result(s, offer).missing, 1);
  growth.optional = true;
  const r = result(s, offer);
  assert.equal(r.missing, 0);
  assert.equal(r.optional, 1);
  assert.ok(r.score > 0);
});

test('filled optional values count, including a real zero', () => {
  const s = seed(), offer = s.offers[0], growth = s.concepts[3];
  growth.optional = true;
  const before = result(s, offer).score;
  offer.v[growth.id].p = 0;
  const after = result(s, offer);
  assert.equal(after.optional, 0);
  assert.ok(after.score < before);
});

test('partial optional mixed fields are omitted without a false zero', () => {
  const s = seed(), offer = s.offers[0], vacation = s.concepts[1];
  vacation.optional = true;
  assert.equal(scoreConcept(vacation, {n: 27}), null);
  offer.v[vacation.id] = {n: 27};
  assert.equal(result(s, offer).optional, 1);
  assert.equal(result(s, offer).missing, 0);
});

test('commute cost and fixed scales are independent of other offers', () => {
  const s = seed(), offer = s.offers[0], commute = s.concepts[2];
  assert.equal(annual(commute, offer.v[commute.id]), 660);
  const base = result(s, offer);
  s.offers.push({id: 20, v: {}});
  assert.deepEqual(result(s, offer), base);
});

test('having no usable data never creates a score', () => {
  const s = seed();
  s.concepts.forEach(c => c.optional = true);
  assert.equal(result(s, {v:{}}).score, null);
  assert.equal(result(s, {v:{}}).missing, 0);
  assert.equal(result(s, {v:{}}).optional, 4);
});
