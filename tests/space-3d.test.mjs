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
