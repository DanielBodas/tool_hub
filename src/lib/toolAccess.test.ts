import { test } from "node:test";
import assert from "node:assert/strict";
import { previewCodeEnabled, principalFor, workspaceFor, workspaceToken, workspaceRequestAllowed, logicalNamespace, PREVIEW_IDENTITY, type AccessPolicy } from "./access-policy.ts";
const env = { TOOLHUB_ADMIN_EMAILS:"owner@example.com", TOOLHUB_PREVIEW_CODE:"long-preview-code-1234567890", VERCEL:"1", VERCEL_ENV:"production", NODE_ENV:"production" } as const;
const policy:AccessPolicy={revision:null,users:[{email:"a@example.com",tools:["gym"]},{email:"b@example.com",tools:["gym"]}],tools:[{id:"gym",mode:"individual",version:1}]};
const admin=principalFor("google","OWNER@example.com",env)!;
const a=principalFor("google","a@example.com",env)!;
const b=principalFor("google","b@example.com",env)!;
test("only verified Google identity or preview-only credentials produce a principal",()=>{
 assert.equal(principalFor(undefined,"owner@example.com",env),null);
 assert.equal(principalFor("preview",PREVIEW_IDENTITY,env),null);
 assert.equal(principalFor("preview",PREVIEW_IDENTITY,{...env,VERCEL_ENV:"preview"})?.admin,true);
 assert.equal(admin.admin,true);assert.equal(a.admin,false);
});
test("deny unassigned access, allow admin and granted user",()=>{
 assert.equal(workspaceFor(policy,null,"gym"),null);
 assert.equal(workspaceFor(policy,a,"finance"),null);
 assert.ok(workspaceFor(policy,admin,"finance"));assert.ok(workspaceFor(policy,a,"gym"));
 assert.equal(workspaceFor(policy,a,"gym",b.email),null);
});
test("individual namespaces differ; admin inspection is read-only and scoped to the selected user",()=>{
 const wa=workspaceFor(policy,a,"gym")!,wb=workspaceFor(policy,b,"gym")!,view=workspaceFor(policy,admin,"gym",b.email)!;
 assert.notDeepEqual(logicalNamespace(wa,"gym",env),logicalNamespace(wb,"gym",env));
 assert.equal(view.readOnly,true);assert.deepEqual(logicalNamespace(view,"gym",env),logicalNamespace(wb,"gym",env));
 assert.equal(workspaceFor(policy,admin,"gym","unknown@example.com"),null);
});
test("shared legacy database and collections retained; switch invalidates old token",()=>{
 const shared:AccessPolicy={...policy,tools:[{id:"gym",mode:"shared",version:2}]};
 const wa=workspaceFor(shared,a,"gym")!,wb=workspaceFor(shared,b,"gym")!;
 assert.deepEqual(logicalNamespace(wa,"gym",env),{database:"gym",prefix:""});
 assert.deepEqual(logicalNamespace(wa,"gym",env),logicalNamespace(wb,"gym",env));
 assert.notEqual(workspaceToken(wa,"secret12345678901234567890"),workspaceToken(workspaceFor(policy,a,"gym")!,"secret12345678901234567890"));
 assert.equal(workspaceFor(shared,admin,"gym",b.email),null);
});
test("preview always uses restricted validation database and isolates branches",()=>{
 const w=workspaceFor(policy,a,"gym")!;
 const x=logicalNamespace(w,"production_db",{...env,VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"feature/a"});
 const y=logicalNamespace(w,"production_db",{...env,VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"feature/b"});
 assert.equal(x.database,"toolhub_validation");assert.notEqual(x.prefix,y.prefix);
 assert.throws(()=>logicalNamespace(w,"production_db",{...env,VERCEL_ENV:"preview"}));
});

test("mutations require the matching scope token and admin inspection never permits writes",()=>{
  const secret="secret12345678901234567890";
  const own=workspaceFor(policy,a,"gym")!, view=workspaceFor(policy,admin,"gym",b.email)!;
  const url="https://toolhub.example/api/gym";
  assert.equal(workspaceRequestAllowed(own,new Request(url,{method:"POST"}),secret),false);
  assert.equal(workspaceRequestAllowed(own,new Request(url,{method:"POST",headers:{"x-toolhub-workspace":workspaceToken(own,secret)}}),secret),true);
  assert.equal(workspaceRequestAllowed(view,new Request(url,{method:"POST",headers:{"x-toolhub-workspace":workspaceToken(view,secret),"x-toolhub-view-user":b.email}}),secret),false);
  assert.equal(workspaceRequestAllowed(view,new Request(url,{headers:{"x-toolhub-workspace":workspaceToken(view,secret),"x-toolhub-view-user":b.email}}),secret),true);
  assert.equal(workspaceRequestAllowed(own,new Request(url,{method:"POST",headers:{"x-toolhub-workspace":workspaceToken(view,secret)}}),secret),false);
  assert.equal(workspaceRequestAllowed(own,new Request(url,{method:"POST",headers:{"x-toolhub-workspace":workspaceToken(own,secret),"sec-fetch-site":"cross-site"}}),secret),false);
});

test("four-digit validation PIN is accepted only in hosted Preview", () => {
  const pin = { ...env, TOOLHUB_PREVIEW_CODE: "2468" };
  assert.equal(previewCodeEnabled(pin), false);
  assert.equal(principalFor("preview", PREVIEW_IDENTITY, pin), null);
  const preview = { ...pin, VERCEL_ENV: "preview" };
  assert.equal(previewCodeEnabled(preview), true);
  assert.equal(principalFor("preview", PREVIEW_IDENTITY, preview)?.admin, true);
  assert.equal(previewCodeEnabled({ ...preview, TOOLHUB_PREVIEW_CODE: "12ab" }), false);
  assert.equal(previewCodeEnabled({ ...preview, TOOLHUB_PREVIEW_CODE: "" }), false);
  assert.equal(previewCodeEnabled({ ...preview, VERCEL: undefined }), false);
  assert.equal(previewCodeEnabled({ ...pin, VERCEL: undefined, VERCEL_ENV: "", NODE_ENV: "development" }), false);
});
