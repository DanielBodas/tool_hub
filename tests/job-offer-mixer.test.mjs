import test from "node:test";
import assert from "node:assert/strict";
import {BUDGET,moveSlider,parseWeightUnits,sliderBounds,startMix} from "../src/modules/job-offer-evaluator/groupWeightMixer.ts";
const initial=()=>startMix([{id:"a",share:40,locked:true},{id:"b",share:30,locked:false},{id:"c",share:20,locked:false},{id:"d",share:10,locked:false}]);
const values=rows=>rows.map(r=>r.units);

test("Increasing a group redistributes the remainder proportionally without altering locked shares",()=>{
  assert.deepEqual(values(moveSlider(initial(),"b",45)),[40,45,10,5]);
  assert.deepEqual(values(moveSlider(initial(),"b",100)),[40,60,0,0]);
  assert.deepEqual(values(moveSlider(initial(),"b",0)),[40,0,40,20]);
  assert.deepEqual(moveSlider(initial(),"a",0),initial());
});
test("The last unlocked group cannot change, and reducing a group restores zero-weight peers",()=>{
  const rows=initial().map(r=>({...r,locked:r.id!=="b"}));
  assert.deepEqual(sliderBounds(rows,"b"),{min:30,max:30});
  assert.equal(moveSlider(rows,"b",0),rows);
  const maxed=moveSlider(initial(),"b",60);
  assert.deepEqual(values(moveSlider(maxed,"b",30)),[40,30,15,15]);
});
test("Equal thirds, slider changes and all-zero legacy weights retain an exact budget",()=>{
  const equal=startMix(["a","b","c"].map(id=>({id,share:0,locked:false})));
  assert.deepEqual(values(equal),[34,33,33]);
  for(let next=-1;next<=101;next++) {
    const rows=moveSlider(initial(),"c",next);
    assert.equal(rows.reduce((a,r)=>a+r.units,0),BUDGET);
    assert.ok(rows.every(r=>Number.isInteger(r.units)&&r.units>=0));
    assert.equal(rows[0].units,40);
  }
  assert.deepEqual(startMix([]),[]);
});
test("Legacy fractional shares are apportioned deterministically and stay integer when reopened",()=>{
  const legacy=[{id:"a",share:25.45,locked:true},{id:"b",share:35.10,locked:false},{id:"c",share:39.45,locked:false}];
  const rounded=startMix(legacy);
  assert.deepEqual(values(rounded),[26,35,39]);
  assert.equal(rounded[0].locked,true);
  assert.deepEqual(startMix(rounded.map(r=>({...r,share:r.units}))),rounded);
  assert.equal(legacy[0].share,25.45,"opening the mixer does not mutate the source");
});
test("Only whole percentages between zero and one hundred can be typed",()=>{
  assert.equal(parseWeightUnits("27"),27);
  assert.equal(parseWeightUnits(" 20 "),20);
  assert.equal(parseWeightUnits("100"),100);
  assert.equal(parseWeightUnits("0"),0);
  for(const input of ["","27,35","27.35","27.0","-1","1e2","20%","101"]) assert.equal(parseWeightUnits(input),null);
  assert.deepEqual(values(moveSlider(initial(),"b",parseWeightUnits("27"))),[40,27,22,11]);
});
