import test from "node:test";
import assert from "node:assert/strict";
import {BUDGET,moveSlider,parseWeightUnits,sliderBounds,startMix} from "../src/modules/job-offer-evaluator/groupWeightMixer.ts";
const initial=()=>startMix([{id:"a",share:40,locked:true},{id:"b",share:30,locked:false},{id:"c",share:20,locked:false},{id:"d",share:10,locked:false}]);
const values=rows=>rows.map(r=>r.units);

test("Increasing a group redistributes the remainder proportionally without altering locked shares",()=>{
  assert.deepEqual(values(moveSlider(initial(),"b",4500)),[4000,4500,1000,500]);
  assert.deepEqual(values(moveSlider(initial(),"b",10000)),[4000,6000,0,0]);
  assert.deepEqual(values(moveSlider(initial(),"b",0)),[4000,0,4000,2000]);
  assert.deepEqual(moveSlider(initial(),"a",0),initial());
});
test("The last unlocked group cannot change, and reducing a group restores zero-weight peers",()=>{
  const rows=initial().map(r=>({...r,locked:r.id!=="b"}));
  assert.deepEqual(sliderBounds(rows,"b"),{min:3000,max:3000});
  assert.equal(moveSlider(rows,"b",0),rows);
  const maxed=moveSlider(initial(),"b",6000);
  assert.deepEqual(values(moveSlider(maxed,"b",3000)),[4000,3000,1500,1500]);
});
test("Equal thirds, tiny changes and all-zero legacy weights retain an exact budget",()=>{
  const equal=startMix(["a","b","c"].map(id=>({id,share:0,locked:false})));
  assert.deepEqual(values(equal),[3334,3333,3333]);
  for(let next=-17;next<10010;next+=11) {
    const rows=moveSlider(initial(),"c",next);
    assert.equal(rows.reduce((a,r)=>a+r.units,0),BUDGET);
    assert.ok(rows.every(r=>Number.isInteger(r.units)&&r.units>=0));
    assert.equal(rows[0].units,4000);
  }
  assert.deepEqual(startMix([]),[]);
});

test("Exact weights accept decimal commas or points without rounding the input",()=>{
  assert.equal(parseWeightUnits("27,35"),2735);
  assert.equal(parseWeightUnits("27.35"),2735);
  assert.equal(parseWeightUnits(" 20 "),2000);
  assert.equal(parseWeightUnits(",5"),50);
  assert.equal(parseWeightUnits("0"),0);
  for(const input of ["","27,351","-1","1e2","20%"]) assert.equal(parseWeightUnits(input),null);
  assert.deepEqual(values(moveSlider(initial(),"b",parseWeightUnits("27,35"))),[4000,2735,2177,1088]);
});
