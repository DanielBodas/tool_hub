import test from "node:test";
import assert from "node:assert/strict";
import { CHUNK_BYTES, MAX_MODEL_BYTES, chunkLength, validSize, validateGlbHeader, textField } from "../src/modules/space-3d/model.ts";
import {parseGlb} from "../src/modules/space-3d/geometry.ts";

function fixture() {
  const values=new Float32Array([0,0,0,1,0,0,0,1,0]);
  const json=JSON.stringify({asset:{version:"2.0"},buffers:[{byteLength:values.byteLength}],bufferViews:[{buffer:0,byteLength:values.byteLength}],accessors:[{bufferView:0,componentType:5126,count:3,type:"VEC3"}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],nodes:[{name:"Triangle",mesh:0}],scenes:[{nodes:[0]}],scene:0});
  const encoded=new TextEncoder().encode(json.padEnd(Math.ceil(json.length/4)*4," "));
  const file=new ArrayBuffer(28+encoded.length+values.byteLength),d=new DataView(file),u=new Uint8Array(file);
  d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,file.byteLength,true);d.setUint32(12,encoded.length,true);d.setUint32(16,0x4e4f534a,true);u.set(encoded,20);
  d.setUint32(20+encoded.length,values.byteLength,true);d.setUint32(24+encoded.length,0x004e4942,true);u.set(new Uint8Array(values.buffer),28+encoded.length);
  return file;
}
test("size limit and last chunk",()=>{
  assert.equal(validSize(MAX_MODEL_BYTES),true);
  assert.equal(validSize(MAX_MODEL_BYTES+1),false);
  assert.equal(chunkLength(CHUNK_BYTES+7,1),7);
  assert.equal(chunkLength(CHUNK_BYTES+7,2),0);
  assert.equal(chunkLength(CHUNK_BYTES+7,-1),0);
  assert.equal(textField("  Gym  ",10,true),"Gym");
});
test("GLB validation and parsing",()=>{
  const file=fixture();
  assert.equal(validateGlbHeader(new Uint8Array(file),file.byteLength),true);
  const scene=parseGlb(file);
  assert.equal(scene.triangles,1);assert.equal(scene.parts.length,1);assert.equal(scene.parts[0].name,"Triangle");
  assert.ok(scene.parts[0].positions.every(Number.isFinite));
  new DataView(file).setUint32(4,1,true);
  assert.throws(()=>parseGlb(file),/GLB/);
});


import { versionNumbers, versionFloor } from "../src/modules/space-3d/versioning.ts";
const row=(id,createdAt,label,versionNumber)=>({_id:id,createdAt,label,versionNumber});
test("new project starts at one, independent of other projects",()=>{
  assert.equal(versionFloor(versionNumbers([]).values())+1,1);
});
test("legacy versions preserve their explicit number and gaps",()=>{
  const numbers=versionNumbers([row("c","2026-03-01","Versión 4"),row("a","2026-01-01","Versión 1"),row("b","2026-02-01","V2")]);
  assert.deepEqual([...numbers], [["a",1],["b",2],["c",4]]);
  assert.equal(versionFloor(numbers.values())+1,5);
});
test("legacy custom and duplicate labels are deterministically disambiguated",()=>{
  const rows=[row("b","2026-01-01","Versión 1"),row("a","2026-01-01","Versión 1"),row("c","2026-03-01","Original")];
  const numbers = versionNumbers(rows);
  assert.equal(numbers.get("a"),1);assert.equal(numbers.get("b"),2);assert.equal(numbers.get("c"),3);
  assert.deepEqual(versionNumbers(rows.map(r=>r._id==="a"?{...r,versionNumber:1}:r)),numbers);
});
test("persisted numbers and the high-water mark survive deletion",()=>{
  const rows=[row("a","2026-01-01","Old",1),row("b","2026-02-01","Old",3)];
  assert.equal(versionFloor(versionNumbers(rows).values(),7)+1,8);
  assert.equal(versionFloor(versionNumbers(rows.slice(0,1)).values(),7)+1,8);
  assert.equal(versionFloor(versionNumbers([]).values(),7)+1,8);
});
