import test from "node:test";
import assert from "node:assert/strict";
import { normalizePolicy, modeFor, changeGrant, changeMode, pendingCount, canInspect, userChanged, toolChanged, matchesPermission } from "./admin-model.ts";
import type { AccessPolicy } from "../../lib/access-policy";

const alice = "alice@example.com", bob = "bob@example.com";
const registry = [{ id:"calendar",name:"Calendario",category:"Familia" }, { id:"space",name:"Espacio 3D",category:"Utilidades" }];
const saved: AccessPolicy = { revision:"r1", users:[{email:alice,tools:["calendar","space"]},{email:bob,tools:[]}], tools:[{id:"calendar",mode:"shared",version:2},{id:"space",mode:"individual",version:1}] };
test("new tools default to individual without changing existing mode or version", () => {
  const result = normalizePolicy(saved, [...registry,{id:"new",name:"Nueva",category:"Otros"}]);
  assert.equal(modeFor(result,"new"),"individual");
  assert.deepEqual(result.tools.slice(0,2),saved.tools);
});
test("grants by tool and by user are the same immutable draft", () => {
  const next = changeGrant(saved,bob,"space",true);
  assert.deepEqual(next.users[1].tools,["space"]);
  assert.deepEqual(saved.users[1].tools,[]);
  assert.equal(pendingCount(saved,next),1);
  assert.equal(pendingCount(saved,changeGrant(next,bob,"space",false)),0);
});
test("reordered permissions are not counted as changes", () => {
  const next = changeGrant(changeGrant(saved,alice,"calendar",false),alice,"calendar",true);
  assert.equal(pendingCount(saved,next),0);
});
test("inspection requires an existing saved individual grant and unchanged draft", () => {
  assert.equal(canInspect(saved,saved,alice,"space"),true);
  assert.equal(canInspect(saved,saved,alice,"calendar"),false);
  assert.equal(canInspect(saved,changeGrant(saved,bob,"space",true),bob,"space"),false);
  assert.equal(canInspect(saved,changeGrant(saved,alice,"space",false),alice,"space"),false);
  assert.equal(canInspect(saved,changeMode(saved,"space","shared"),alice,"space"),false);
});
test("pending changes include removals and mode changes, not versions", () => {
  const draft = changeMode({...saved,users:saved.users.filter(u=>u.email!==bob)},"space","shared");
  assert.equal(pendingCount(saved,draft),2);
  assert.equal(draft.tools[1].version,1);
});
test("changed grants are highlighted from both directions without changing other entities", () => {
  const next = changeGrant(saved,bob,"space",true);
  assert.equal(userChanged(saved,next,bob),true);
  assert.equal(userChanged(saved,next,alice),false);
  assert.equal(toolChanged(saved,next,"space"),true);
  assert.equal(toolChanged(saved,next,"calendar"),false);
  const reverted=changeGrant(next,bob,"space",false);
  assert.equal(userChanged(saved,reverted,bob),false);
  assert.equal(toolChanged(saved,reverted,"space"),false);
});
test("mode changes mark only the affected tool; permission filters never modify policy", () => {
  const next=changeMode(saved,"space","shared");
  assert.equal(toolChanged(saved,next,"space"),true);
  assert.equal(userChanged(saved,next,alice),false);
  assert.equal(matchesPermission(true,"all"),true);
  assert.equal(matchesPermission(false,"all"),true);
  assert.equal(matchesPermission(true,"allowed"),true);
  assert.equal(matchesPermission(false,"allowed"),false);
  assert.equal(matchesPermission(true,"denied"),false);
  assert.equal(matchesPermission(false,"denied"),true);
});
test("removing a user flags all previously granted tools", () => {
  const next={...saved, users:saved.users.filter(u=>u.email!==alice)};
  assert.equal(userChanged(saved,next,alice),true);
  assert.equal(toolChanged(saved,next,"space"),true);
  assert.equal(toolChanged(saved,next,"calendar"),true);
});
