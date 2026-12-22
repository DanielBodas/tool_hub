/**
 * Isolated real-browser smoke test of the actual route-motion controller,
 * loading latch and shared CSS. Run with Node 24:
 * CHROMIUM_PATH=/usr/bin/chromium node scripts/check-route-motion.mjs
 * Requires the project's existing Playwright development dependency.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { stripTypeScriptTypes, createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const root = new URL("../", import.meta.url);
const css = readFileSync(new URL("src/app/hub.css", root), "utf8");
const modules = new Map(
  ["hub-route-motion", "hub-route-motion-state", "shared-title-motion", "loading-latch"].map(name => [
    "/" + name + ".js",
    stripTypeScriptTypes(readFileSync(new URL("src/lib/" + name + ".ts", root), "utf8"))
      .replace(/from "(\.\/[^"]+)"/g, 'from "$1.js"'),
  ]),
);

const fixture = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
:root { --background:#f8fafc; --card:#fff; --foreground:#172033; --muted:#e2e8f0; --muted-foreground:#64748b; --primary:#2463eb; --border:#dce1e8; --app-header-height:72px; }
* { box-sizing:border-box; } body { margin:0; color:var(--foreground); font:14px system-ui; background:var(--background); }
header { position:sticky; top:0; z-index:40; width:100%; height:72px; display:flex; align-items:center; justify-content:space-between; padding:24px 12px 0; background:white; border-bottom:1px solid var(--border); }
main { min-height:calc(100vh - 72px); display:flex; flex-direction:column; }
h1,h2,p { margin:0; } .hidden { display:none; }
.flex-1 { flex:1; } .flex-col { flex-direction:column; }
.hub-header-name { font-size:12px; font-weight:800; } .hub-tool-name { font-size:16px; }
.tool-opening-brand { width:100%; } .hub-loading-mark { background:#2463eb; }
section { padding:16px; } .fixture-card { margin-top:10px; padding:16px; background:white; border:1px solid var(--border); border-radius:14px; }
a { color:inherit; text-decoration:none; } .fixture-app { margin:12px; padding:16px; background:white; border-radius:12px; min-height:300px; }
${css}
</style><body>
<header data-hub-path="/dashboard" class="app-header"><strong>ToolHub</strong><span>Configuración</span></header>
<main id="app-workspace" class="tool-opening-shell" data-opening-mode="initial" data-opening-managed>
  <div class="tool-opening-feedback flex-1 flex-col">
    <div class="tool-opening-brand flex-1 flex-col"><div class="hub-loading"><div class="hub-loading-mark"></div><p>Cargando…</p></div></div>
    <div class="tool-opening-quiet" role="status"><span class="tool-opening-quiet-track"><span></span></span><span>Cargando contenido…</span></div>
  </div>
  <div class="tool-opening-content flex-1 flex-col"></div>
</main>
<script type="module">
import { beginHubRouteMotion, findVisibleHeaderTitle } from "/hub-route-motion.js";
import { createLoadingLatch, hasActiveOpeningSignal } from "/loading-latch.js";
const root=document.querySelector("#app-workspace"), body=root.querySelector(".tool-opening-content"), header=document.querySelector("header");
let routeTimer,dataTimer;
const latch=createLoadingLatch(visible=>{root.toggleAttribute("data-opening-held",visible);body.inert=visible;});
const sync=()=>latch.update(hasActiveOpeningSignal(body));
new MutationObserver(sync).observe(body,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden","style","class","data-tool-opening"]});
const card='<section class="hub-dashboard" data-hub-dashboard data-hub-dashboard-ready="true"><h1>Tus herramientas</h1><div class="fixture-card"><a id="open" href="#"><h2 class="hub-tool-name" data-hub-tool-title="space-3d" data-hub-title-kind="card">Espacio 3D</h2><p>Modelos y espacios</p></a></div><div class="fixture-card">Calendario familiar</div><div class="fixture-card">Inventario de pañales</div></section>';
function dashboard(){header.dataset.hubPath="/dashboard";header.innerHTML="<strong>ToolHub</strong><span>Configuración</span>";body.innerHTML=card;}
function tool(){header.dataset.hubPath="/tools/space-3d";header.innerHTML='<a href="#" id="back">‹ Panel</a><span data-hub-tool-title="space-3d" data-hub-title-kind="header" class="hub-header-name">Espacio 3D</span><span>Salir</span>';}
window.navigate=(direction,routeMs,dataMs)=>{
  if(direction==="open")beginHubRouteMotion("space-3d","open",body.querySelector("[data-hub-tool-title]"));
  else beginHubRouteMotion("space-3d","back",findVisibleHeaderTitle("space-3d"));
  routeTimer=setTimeout(()=>{
    if(direction==="open")tool();else{header.dataset.hubPath="/dashboard";header.innerHTML="<strong>ToolHub</strong>";}
    body.innerHTML='<span class="hidden" data-tool-opening="route"></span>';
    dataTimer=setTimeout(()=>{
      if(direction==="open"){tool();body.innerHTML='<div class="fixture-app"><h1>Mis espacios</h1><p>Modelos cargados</p></div>';}
      else dashboard();
    },dataMs);
  },routeMs);
};
window.reset=()=>{clearTimeout(routeTimer);clearTimeout(dataTimer);dashboard();root.dataset.openingMode="initial";};
window.cold=()=>{body.innerHTML='<span class="hidden" data-tool-opening="route"></span>';};
dashboard();window.fixtureReady=true;
</script></body></html>`;

const server=createServer((req,res)=>{
  if(modules.has(req.url)){res.writeHead(200,{"Content-Type":"text/javascript"});res.end(modules.get(req.url));}
  else {res.writeHead(200,{"Content-Type":"text/html"});res.end(fixture);}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const path=process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium")?"/usr/bin/chromium":undefined);
const browser=await chromium.launch({headless:true,executablePath:path,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
const errors=[];
page.on("pageerror",error=>errors.push(String(error)));
const url="http://127.0.0.1:"+server.address().port;
const state=()=>page.evaluate(()=>{
  const scene=document.querySelector(".hub-route-scene"), moving=document.querySelector(".hub-moving-title");
  const brand=document.querySelector("#app-workspace .tool-opening-brand"), feedback=brand.parentElement;
  const painted=e=>getComputedStyle(e).display!=="none" && e.getClientRects().length>0;
  return {phase:document.documentElement.dataset.hubRouteMotion??null,
    sceneOpacity:scene?Number(getComputedStyle(scene).opacity):null,
    waiting:!!scene?.hasAttribute("data-waiting"),
    title:!!moving,
    sameClock:!!scene&&!!moving&&scene.getAnimations()[0]?.startTime===moving.getAnimations()[0]?.startTime,
    logo:painted(brand)&&painted(feedback),
    quiet:painted(feedback)&&painted(document.querySelector("#app-workspace .tool-opening-quiet")),
    mode:document.querySelector("#app-workspace").dataset.openingMode};
});
const waitMotion=()=>page.waitForFunction(()=>document.documentElement.dataset.hubRouteMotion==="animating");
const waitDone=()=>page.waitForFunction(()=>!document.documentElement.hasAttribute("data-hub-route-motion"));
try{
  await page.goto(url);await page.waitForFunction(()=>window.fixtureReady);
  // A true initial document still has the branded loading treatment.
  await page.evaluate(()=>window.cold());
  await page.waitForFunction(()=>document.querySelector("#app-workspace").hasAttribute("data-opening-held"));
  assert.equal((await state()).logo,true);
  await page.evaluate(()=>window.reset());
  await page.waitForFunction(()=>!document.querySelector("#app-workspace").hasAttribute("data-opening-held"));

  // Route+data taking >420 ms used to animate to the splash. The previous
  // scene must remain opaque and the only progress is a tiny line.
  await page.evaluate(()=>window.navigate("open",100,900));
  await page.waitForFunction(()=>document.querySelector(".hub-route-scene")?.hasAttribute("data-waiting"));
  let s=await state();
  assert.equal(s.phase,"waiting");assert.equal(s.sceneOpacity,1);assert.equal(s.title,false);assert.equal(s.logo,false);assert.equal(s.mode,"navigation");
  if(process.env.ROUTE_MOTION_SCREENSHOTS)await page.screenshot({path:process.env.ROUTE_MOTION_SCREENSHOTS+"/waiting.png"});
  await waitMotion();s=await state();
  assert.equal(s.title,true);assert.equal(s.sameClock,true);assert.equal(s.logo,false);assert.equal(s.quiet,false);
  if(process.env.ROUTE_MOTION_SCREENSHOTS)await page.screenshot({path:process.env.ROUTE_MOTION_SCREENSHOTS+"/reveal.png"});
  await waitDone();assert.equal((await state()).title,false);
  assert.equal(await page.locator(".fixture-app h1").textContent(),"Mis espacios");

  // Return direction also waits for the settled catalog.
  await page.evaluate(()=>window.navigate("back",60,80));await waitMotion();
  s=await state();assert.equal(s.title,true);assert.equal(s.sameClock,true);assert.equal(s.logo,false);
  await waitDone();assert.equal(await page.locator(".hub-tool-name").textContent(),"Espacio 3D");

  // A pathological load must release the visual lock after the deadline,
  // but remain unbranded, and the final content must still appear.
  await page.evaluate(()=>window.navigate("open",80,4000));await waitDone();
  s=await state();assert.equal(s.logo,false);assert.equal(s.quiet,true);assert.equal(s.sceneOpacity,null);
  await page.waitForSelector(".fixture-app");await page.waitForFunction(()=>!document.querySelector("#app-workspace").hasAttribute("data-opening-held"));
  // Reduced-motion users have no cloned scene and never replay the logo.
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.evaluate(()=>window.navigate("back",50,120));
  await page.waitForFunction(()=>document.querySelector("#app-workspace").hasAttribute("data-opening-held"));
  s=await state();assert.equal(s.logo,false);assert.equal(s.phase,null);
  await page.waitForSelector(".hub-tool-name");
  assert.deepEqual(errors,[]);
  console.log("PASS: cold start, slow opening, synchronized reveal, return, timeout and reduced motion on 390×844 mobile viewport.");
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
