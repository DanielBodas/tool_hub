import test from "node:test";
import assert from "node:assert/strict";
import { routeMotionPhase, ROUTE_PROGRESS_DELAY_MS, ROUTE_READY_SETTLE_MS, ROUTE_FALLBACK_MS } from "./hub-route-motion-state.ts";
import { canAnimateTitle, type TitleSnapshot } from "./shared-title-motion.ts";

const fromPath = "/dashboard", toPath = "/tools/space-3d";
const pending = { elapsed:0, path:fromPath, fromPath, toPath, ready:false, loading:false, target:false, readyFor:0 };
test("holds the previous scene until the destination title and workspace exist", () => {
  assert.equal(routeMotionPhase(pending), "wait");
  assert.equal(routeMotionPhase({...pending, path:toPath, target:true}), "wait");
  const ready={...pending,path:toPath,ready:true,target:true};
  assert.equal(routeMotionPhase({...ready,readyFor:ROUTE_READY_SETTLE_MS-1}),"wait");
  assert.equal(routeMotionPhase({...ready,readyFor:ROUTE_READY_SETTLE_MS}),"animate");
});
test("slow navigation never animates to a loading screen", () => {
  const opening = {...pending, path:toPath, loading:true, target:true};
  for (const elapsed of [ROUTE_PROGRESS_DELAY_MS, 420, 1200, 2500, ROUTE_FALLBACK_MS-1]) {
    assert.equal(routeMotionPhase({...opening,elapsed}),"wait");
  }
  assert.equal(routeMotionPhase({...opening,elapsed:ROUTE_FALLBACK_MS}),"release");
  assert.equal(routeMotionPhase({...opening,loading:false,ready:true,readyFor:ROUTE_READY_SETTLE_MS,elapsed:2400}),"animate");
});
test("a readiness gap between route and client data cannot start a second reveal", () => {
  const arrived={...pending,path:toPath,target:true,ready:true};
  assert.equal(routeMotionPhase({...arrived,readyFor:50}),"wait");
  assert.equal(routeMotionPhase({...arrived,readyFor:150,loading:true}),"wait");
  assert.equal(routeMotionPhase({...arrived,readyFor:0}),"wait");
  assert.equal(routeMotionPhase({...arrived,readyFor:ROUTE_READY_SETTLE_MS}),"animate");
});
test("return waits for the restored dashboard preferences and matching title", () => {
  const back = {...pending,fromPath:toPath,toPath:fromPath,path:fromPath,target:true};
  assert.equal(routeMotionPhase(back),"wait");
  assert.equal(routeMotionPhase({...back,ready:true,readyFor:ROUTE_READY_SETTLE_MS}),"animate");
});
test("redirects and an uncommitted navigation never leave an opaque scene", () => {
  assert.equal(routeMotionPhase({...pending,path:"/login"}),"release");
  assert.equal(routeMotionPhase({...pending,elapsed:ROUTE_FALLBACK_MS}),"release");
  assert.equal(routeMotionPhase({...pending,path:toPath,elapsed:ROUTE_FALLBACK_MS}),"release");
});
test("shared title allows compact mobile labels only for the identified tool", () => {
  const full:TitleSnapshot = {x:30,y:320,width:200,height:28,text:"Comparador de ofertas de trabajo",fontFamily:"system-ui",fontStyle:"normal",fontSize:"16px",fontWeight:"750",lineHeight:"20px",letterSpacing:"normal",color:"black",textAlign:"left",whiteSpace:"normal",overflowWrap:"anywhere",wordBreak:"normal"};
  const compact:TitleSnapshot = {...full,x:120,y:22,width:110,height:14,fontSize:"12px",text:"Comparador"};
  assert.equal(canAnimateTitle(full,compact),false);
  assert.equal(canAnimateTitle(full,compact,true),true);
  assert.equal(canAnimateTitle(compact,full,true),true);
});
