// Isolated UI smoke test. Run after npm run preflight and npm install --no-save --ignore-scripts esbuild@0.25.12.
// Uses synthetic data with intercepted API calls; never connects to MongoDB.
import {chromium} from "@playwright/test";
import {build} from "esbuild";
import {createServer} from "node:http";
import {readFile,readdir} from "node:fs/promises";
import assert from "node:assert/strict";
import {createDecisionPreset,createDecisionDemoOffers} from "../../src/modules/job-offer-evaluator/decisionPreset.ts";
import {DEFAULT_FUEL_SETTINGS} from "../../src/modules/job-offer-evaluator/initialData.ts";
const {outputFiles}=await build({
  stdin:{contents:`import {createRoot} from "react-dom/client";
    import {JobOfferEvaluatorModule} from "./src/modules/job-offer-evaluator/JobOfferEvaluatorModule";
    createRoot(document.getElementById("root")).render(<main className="p-3"><JobOfferEvaluatorModule/></main>);`,resolveDir:process.cwd(),loader:"tsx"},
  jsx:"automatic",bundle:true,write:false,plugins:[{name:"isolated-workspace",setup(b){
    b.onResolve({filter:/^@\/components\/WorkspaceProvider$/},()=>({path:"workspace",namespace:"fixture"}));
    b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:'export function useWorkspace(){return {scopedFetch:fetch,readOnly:false,storageKey:k=>"fixture-"+k}}',loader:"js"}));
  }}]
});
const css=await Promise.all((await readdir(".next/static/chunks")).filter(f=>f.endsWith(".css")).map(f=>readFile(".next/static/chunks/"+f,"utf8")));
const server=createServer((req,res)=>{
 if(req.url==="/app.js"){res.setHeader("Content-Type","text/javascript");res.end(outputFiles[0].contents)}
 else if(req.url==="/app.css"){res.setHeader("Content-Type","text/css");res.end(css.join("\n"))}
 else {res.setHeader("Content-Type","text/html");res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>')}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
let state={...createDecisionPreset(),offers:[createDecisionDemoOffers()[0]],fuel:DEFAULT_FUEL_SETTINGS,mealSaving:3,gates:{minFixedAnnual:65000},revision:"1"};
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const errors=[];page.on("pageerror",error=>errors.push(error.message));
 await page.route("**/api/job-offer-evaluator",async route=>{
   if(route.request().method()==="POST"){
     const body=route.request().postDataJSON();
     assert.equal(body.revision,state.revision);
     state={...body,revision:String(Number(state.revision)+1)};
     await route.fulfill({json:{success:true,revision:state.revision}});
   }else await route.fulfill({json:state});
 });
 const overflow=async()=>{
   const geometry=await page.evaluate(()=>({w:innerWidth,doc:document.documentElement.scrollWidth,dialogs:[...document.querySelectorAll("dialog[open]")].map(d=>({w:d.clientWidth,s:d.scrollWidth}))}));
   assert.ok(geometry.doc<=geometry.w&&geometry.dialogs.every(d=>d.w>=d.s),JSON.stringify(geometry));
 };
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole("button",{name:"Nueva oferta",exact:true}).click();
 await page.getByLabel("Título del puesto").fill("Product Owner");
 await page.getByLabel("Empresa",{exact:true}).fill("Empresa ficticia");
 await page.getByRole("button",{name:"Candidatura",exact:true}).click();
 await page.getByLabel("Estado de candidatura").selectOption("applied");
 await page.getByLabel("Fecha del hito").fill("2026-12-01");
 await page.getByLabel("Rango anunciado: mínimo").fill("70000");
 await page.getByLabel("Rango anunciado: máximo").fill("80000");
 await page.getByLabel("Mi rango objetivo: mínimo").fill("95000");
 await page.getByLabel("Mi rango objetivo: máximo").fill("85000");
 await page.getByRole("button",{name:"Guardar oferta"}).click();
 await page.getByRole("alert").filter({hasText:/Revisa tu rango objetivo/}).waitFor();
 await page.getByLabel("Mi rango objetivo: mínimo").fill("85000");
 await page.getByLabel("Mi rango objetivo: máximo").fill("95000");
 await page.getByText("Anuncio y condiciones",{exact:true}).click();
 await page.getByLabel("Enlace al anuncio").fill("https://example.com/job");
 await page.getByLabel("Descripción y condiciones de la oferta").fill("Responsable de producto. 2 días de teletrabajo.");
 await overflow();
 await page.setViewportSize({width:320,height:680});await overflow();
 await page.setViewportSize({width:390,height:844});
 if(process.env.JOB_OPPORTUNITY_SCREENSHOT)await page.screenshot({path:process.env.JOB_OPPORTUNITY_SCREENSHOT});
 await page.getByRole("button",{name:"Guardar oferta"}).click();
 let card=page.locator("article").filter({hasText:"Empresa ficticia"});
 await card.getByRole("button",{name:"Cambiar estado: Aplicado · esperando"}).waitFor();
 assert.equal(state.offers[1].application.targetSalary.min,85000);
 assert.equal(state.offers[1].values.c_salary_base,undefined);
 await card.getByRole("button",{name:"Ver detalle"}).click();
 await page.getByRole("region",{name:"Estimación de puntos"}).waitFor();
 await page.getByText("Historial de candidatura",{exact:true}).click();
 await page.getByText("01/12/2026",{exact:true}).last().waitFor();
 await overflow();
 await page.getByRole("button",{name:"Cerrar editor"}).click();
 await card.getByRole("button",{name:"Cambiar estado: Aplicado · esperando"}).click();
 await page.getByLabel("Estado de candidatura").selectOption("hr_interview");
 await page.getByLabel("Fecha del hito").fill("2026-12-10");
 await page.getByLabel("Nota del hito").fill("Entrevista inicial");
 await page.getByRole("button",{name:"Guardar oferta"}).click();
 await card.getByRole("button",{name:"Cambiar estado: Entrevista RRHH"}).waitFor();
 await card.getByRole("button",{name:"Cambiar estado: Entrevista RRHH"}).click();
 await page.getByLabel("Estado de candidatura").selectOption("cancelled");
 await page.getByLabel("Fecha del hito").fill("2026-12-15");
 await page.getByLabel("Nota del hito").fill("Vacante cancelada");
 await page.getByRole("button",{name:"Guardar oferta"}).click();
 await card.getByRole("button",{name:"Cambiar estado: Proceso cancelado"}).waitFor();
 assert.equal(state.offers[1].application.history.length,3);
 await page.reload();
 await page.getByRole("button",{name:/^Cerradas/}).click();
 await card.getByRole("button",{name:"Cambiar estado: Proceso cancelado"}).waitFor();
 await card.getByRole("button",{name:"Ver detalle"}).click();
 await page.getByText("Historial de candidatura",{exact:true}).click();
 await page.getByText("Vacante cancelada",{exact:true}).waitFor();
 await page.getByText("Entrevista inicial",{exact:true}).waitFor();
 await overflow();
 assert.deepEqual(errors,[]);
 console.log("Opportunity UI: ranges, validation, points, source, application stages, cancellation, history, reload and mobile widths passed.");
} finally {await browser.close();await new Promise(r=>server.close(r))}
