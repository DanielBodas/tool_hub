import test from "node:test";
import assert from "node:assert/strict";
import { routeMotionPhase, routeBodyPhase, ROUTE_TITLE_GRACE_MS, ROUTE_READY_SETTLE_MS, ROUTE_BODY_FALLBACK_MS, ROUTE_FALLBACK_MS, type RouteMotionInput } from "./hub-route-motion-state.ts";
import { canAnimateTitle, type TitleSnapshot } from "./shared-title-motion.ts";

const fromPath = "/dashboard", toPath = "/tools/space-3d";
const pending:RouteMotionInput = { direction:"open",elapsed:0,path:fromPath,fromPath,toPath,ready:false,loading:false,target:false,readyFor:0 };
test("quick route uses one synchronized reveal when target and workspace have settled", () => {
  assert.equal(routeMotionPhase(pending),"wait");
  const ready={...pending,path:toPath,ready:true,target:true,elapsed:100};
  assert.equal(routeMotionPhase({...ready,readyFor:ROUTE_READY_SETTLE_MS-1}),"wait");
  assert.equal(routeMotionPhase({...ready,readyFor:ROUTE_READY_SETTLE_MS}),"animate");
});
test("the optimistic header supplies a moving title even before the server route commits", () => {
  const opening={...pending,target:true};
  assert.equal(routeMotionPhase({...opening,elapsed:ROUTE_TITLE_GRACE_MS-1}),"wait");
  assert.equal(routeMotionPhase({...opening,elapsed:ROUTE_TITLE_GRACE_MS}),"title");
});
test("a data delay beyond the previous 3.2-second deadline cannot discard the title", () => {
  const slow={...pending,path:toPath,loading:true,target:true,elapsed:4200};
  assert.equal(routeMotionPhase(slow),"title");
  assert.equal(routeBodyPhase(slow),"wait");
  assert.equal(routeBodyPhase({...slow,loading:false,ready:true,readyFor:ROUTE_READY_SETTLE_MS}),"reveal");
});
test("a route/data handoff does not reveal the retained body during its readiness gap", () => {
  const opening={...pending,path:toPath,target:true,elapsed:500};
  assert.equal(routeBodyPhase({...opening,ready:true,readyFor:50}),"wait");
  assert.equal(routeBodyPhase({...opening,ready:true,readyFor:150,loading:true}),"wait");
  assert.equal(routeBodyPhase({...opening,ready:true,readyFor:ROUTE_READY_SETTLE_MS}),"reveal");
});
test("exceptionally slow data reveals only the compact loading status after title animation", () => {
  const slow={...pending,path:toPath,loading:true,target:true,elapsed:ROUTE_BODY_FALLBACK_MS};
  assert.equal(routeMotionPhase(slow),"title");
  assert.equal(routeBodyPhase(slow),"reveal");
  assert.equal(routeBodyPhase({...slow,path:fromPath}),"wait");
  assert.equal(routeBodyPhase({...slow,path:fromPath,elapsed:ROUTE_FALLBACK_MS}),"release");
});
test("return preserves a synchronized title until the actual catalog card is available", () => {
  const back:RouteMotionInput={...pending,direction:"back",fromPath:toPath,toPath:fromPath,path:fromPath,target:true,elapsed:4200};
  assert.equal(routeMotionPhase(back),"wait");
  assert.equal(routeMotionPhase({...back,ready:true,readyFor:ROUTE_READY_SETTLE_MS}),"animate");
});
test("redirects, absent cards and uncommitted routes release visual locks", () => {
  const redirected={...pending,path:"/login"};
  assert.equal(routeMotionPhase(redirected),"release");
  assert.equal(routeBodyPhase(redirected),"release");
  assert.equal(routeMotionPhase({...pending,elapsed:ROUTE_FALLBACK_MS}),"release");
  assert.equal(routeMotionPhase({...pending,path:toPath,ready:true,readyFor:ROUTE_READY_SETTLE_MS,elapsed:400}),"release");
});
test("shared title allows compact mobile labels only for the identified tool", () => {
  const full:TitleSnapshot = {x:30,y:320,width:200,height:28,text:"Comparador de ofertas de trabajo",fontFamily:"system-ui",fontStyle:"normal",fontSize:"16px",fontWeight:"750",lineHeight:"20px",letterSpacing:"normal",color:"black",textAlign:"left",whiteSpace:"normal",overflowWrap:"anywhere",wordBreak:"normal"};
  const compact:TitleSnapshot = {...full,x:120,y:22,width:110,height:14,fontSize:"12px",text:"Comparador"};
  assert.equal(canAnimateTitle(full,compact),false);
  assert.equal(canAnimateTitle(full,compact,true),true);
  assert.equal(canAnimateTitle(compact,full,true),true);
});
