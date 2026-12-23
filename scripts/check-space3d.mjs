import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const out = await mkdtemp(join(tmpdir(),"space3d-qa-"));
await build({entryPoints:["scripts/space3d-test-entry.tsx"],bundle:true,jsx:"automatic",outdir:out,alias:{
  "@/components/WorkspaceProvider":resolve("scripts/space3d-test-workspace.ts"),
  "@/components/ToolOpening":resolve("src/components/ToolOpening.tsx")
}});
const globalCSS=(await readFile("src/app/globals.css","utf8")).replace(/@import "tailwindcss";/,"");
const baseCSS=`*{box-sizing:border-box}body{margin:0}button,input,select,textarea{font:inherit}button{border:0}p,h2{margin:0}.flex{display:flex}.flex-1{flex:1 1 0%}.flex-col{flex-direction:column}.min-w-0{min-width:0}.min-h-0{min-height:0}.w-full{width:100%}.overflow-hidden{overflow:hidden}.fixture-header{flex:none;height:var(--app-header-height);padding:.5rem;background:var(--card)}#root{display:flex;flex-direction:column;height:100%;min-height:0}body{min-height:100dvh}.tool-opening-content{display:flex}.space3d-stage{min-height:0}`;
const server=createServer(async(req,res)=>{
  if(req.url==="/") {
    res.setHeader("Content-Type","text/html");
    res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>${globalCSS}${baseCSS}</style><link rel="stylesheet" href="/space3d-test-entry.css"><div id="root"></div><script src="/space3d-test-entry.js"></script>`);
    return;
  }
  if(req.url==="/space3d-test-entry.js"||req.url==="/space3d-test-entry.css"){
    res.setHeader("Content-Type",req.url.endsWith(".js")?"text/javascript":"text/css");
    res.end(await readFile(join(out,req.url.slice(1))));return;
  }
  res.statusCode=404;res.end();
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,...(process.env.SPACE3D_CHROMIUM?{executablePath:process.env.SPACE3D_CHROMIUM}:{})});
function fixture(){
  const values=new Float32Array([0,0,0,1,0,0,0,1,0]);
  const json=JSON.stringify({asset:{version:"2.0"},buffers:[{byteLength:values.byteLength}],bufferViews:[{buffer:0,byteLength:values.byteLength}],accessors:[{bufferView:0,componentType:5126,count:3,type:"VEC3"}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],nodes:[{name:"Triangle",mesh:0}],scenes:[{nodes:[0]}],scene:0});
  const encoded=new TextEncoder().encode(json.padEnd(Math.ceil(json.length/4)*4," "));
  const file=new ArrayBuffer(28+encoded.length+values.byteLength),d=new DataView(file),u=new Uint8Array(file);
  d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,file.byteLength,true);d.setUint32(12,encoded.length,true);d.setUint32(16,0x4e4f534a,true);u.set(encoded,20);
  d.setUint32(20+encoded.length,values.byteLength,true);d.setUint32(24+encoded.length,0x004e4942,true);u.set(new Uint8Array(values.buffer),28+encoded.length);
  return Buffer.from(file);
}
const glb=fixture(), fake=(id,projectId,name,versionNumber)=>({id,projectId,name,versionNumber,label:"Versión "+versionNumber,note:"Notas de prueba",filename:"fixture.glb",size:glb.length,createdAt:"2026-01-01",updatedAt:"2026-01-01"});
let models=[fake("a1","a","Gimnasio",1),fake("a3","a","Gimnasio",3),fake("b1","b","Casa",1)];
let nextVersions={a:5,b:2},downloads=0,created=null;
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.on("pageerror",err=>console.error(err));
  await page.route("**/api/space-3d*",async route=>{
    const req=route.request(),url=new URL(req.url()),body=req.method()!=="GET"?req.postDataJSON():null;
    let data;
    if(req.method()==="GET"){
      if(url.searchParams.has("chunk")){downloads++;data={data:glb.toString("base64")}}
      else data={versions:models,nextVersions};
    }else if(req.method()==="POST"&&body.action==="create"){
      assert.equal(body.projectId,"a");assert.equal("label" in body,false);
      created=fake("a5","a","Gimnasio",5);data={id:created.id,versionNumber:5};nextVersions.a=6;
    }else if(req.method()==="POST"&&body.action==="finalize"){models=[...models,created];data={version:created}}
    else data={ok:true};
    await route.fulfill({json:data});
  });
  await page.goto(origin);
  const picker=page.getByLabel("Seleccionar espacio");
  await picker.waitFor();assert.equal(await picker.inputValue(),"");
  assert.equal(downloads,0);assert.equal(await page.locator("canvas").count(),0);
  async function noScroll(){
    const m=await page.evaluate(()=>({h:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth,vh:innerHeight,vw:innerWidth,stage:document.querySelector(".space3d-stage").getBoundingClientRect().height}));
    assert.ok(m.h<=m.vh+1&&m.w<=m.vw+1,JSON.stringify(m));
    assert.ok(m.stage>150,JSON.stringify(m));
  }
  for(const size of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1440,height:900}]){await page.setViewportSize(size);await noScroll()}
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:"Subir modelo",exact:true}).click();
  await page.getByText("Versión 1",{exact:true}).waitFor();
  await page.getByLabel("Espacio de destino").selectOption("a");
  await page.getByText("Versión 5",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Cancelar"}).click();
  assert.equal(downloads,0);
  await picker.selectOption("a");await page.locator("canvas").waitFor();
  assert.equal(await page.getByLabel("Versión del modelo").inputValue(),"a3");
  assert.equal(downloads,1);await noScroll();
  await page.getByLabel("Versión del modelo").selectOption("a1");await page.waitForFunction(()=>document.querySelector("canvas"));
  assert.equal(downloads,2);
  await page.getByRole("button",{name:"Vaciar visor"}).click();
  assert.equal(await picker.inputValue(),"");assert.equal(await page.locator("canvas").count(),0);
  await page.getByRole("button",{name:"Subir modelo",exact:true}).click();
  await page.getByLabel("Espacio de destino").selectOption("a");
  await page.locator('input[type="file"]').setInputFiles({name:"fixture.glb",mimeType:"model/gltf-binary",buffer:glb});
  await page.getByRole("button",{name:"Guardar modelo"}).click();
  await page.locator("canvas").waitFor();
  assert.equal(await page.getByLabel("Versión del modelo").inputValue(),"a5");
  assert.equal(downloads,2,"uploaded bytes should be reused");
  await noScroll();
  await page.reload();await picker.waitFor();assert.equal(await picker.inputValue(),"");assert.equal(downloads,2);
  await noScroll();
  if(process.env.SPACE3D_SCREENSHOT)await page.screenshot({path:process.env.SPACE3D_SCREENSHOT});
  console.log("Espacio 3D: empty startup, no GLB request, version preview, selection, clearing, upload, reload, and four viewport sizes passed.");
} finally {await browser.close();await new Promise(r=>server.close(r));await rm(out,{recursive:true,force:true})}
