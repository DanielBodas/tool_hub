import test from "node:test";
import assert from "node:assert/strict";
import { routeMotionPhase, ROUTE_LOADING_GRACE_MS, ROUTE_FALLBACK_MS } from "./hub-route-motion-state.ts";
import { canAnimateTitle, type TitleSnapshot } from "./shared-title-motion.ts";

const fromPath = "/dashboard", toPath = "/tools/space-3d";
const pending = { elapsed:0, path:fromPath, fromPath, toPath, ready:false, loading:false, target:false };
test("holds the previous scene until the destination title and workspace exist", () => {
  assert.equal(routeMotionPhase(pending), "wait");
  assert.equal(routeMotionPhase({...pending, path:toPath, target:true}), "wait");
  assert.equal(routeMotionPhase({...pending, path:toPath, ready:true, target:true}), "animate");
});
test("a real slow loader receives the same cross-dissolve without creating another indicator", () => {
  const opening = {...pending, path:toPath, loading:true, target:true};
  assert.equal(routeMotionPhase({...opening,elapsed:ROUTE_LOADING_GRACE_MS-1}),"wait");
  assert.equal(routeMotionPhase({...opening,elapsed:ROUTE_LOADING_GRACE_MS}),"animate");
});
test("return waits for the restored dashboard preferences and matching title", () => {
  const back = {...pending,fromPath:toPath,toPath:fromPath,path:fromPath,target:true};
  assert.equal(routeMotionPhase(back),"wait");
  assert.equal(routeMotionPhase({...back,ready:true}),"animate");
});
test("redirects and an uncommitted navigation never leave an opaque scene", () => {
  assert.equal(routeMotionPhase({...pending,path:"/login"}),"release");
  assert.equal(routeMotionPhase({...pending,elapsed:ROUTE_FALLBACK_MS}),"release");
  assert.equal(routeMotionPhase({...pending,path:toPath,elapsed:ROUTE_FALLBACK_MS}),"animate");
});
test("shared title allows compact mobile labels only for the identified tool", () => {
  const full:TitleSnapshot = {x:30,y:320,width:200,height:28,text:"Comparador de ofertas de trabajo",fontFamily:"system-ui",fontStyle:"normal",fontSize:"16px",fontWeight:"750",lineHeight:"20px",letterSpacing:"normal",color:"black",textAlign:"left",whiteSpace:"normal",overflowWrap:"anywhere",wordBreak:"normal"};
  const compact:TitleSnapshot = {...full,x:120,y:22,width:110,height:14,fontSize:"12px",text:"Comparador"};
  assert.equal(canAnimateTitle(full,compact),false);
  assert.equal(canAnimateTitle(full,compact,true),true);
  assert.equal(canAnimateTitle(compact,full,true),true);
});
