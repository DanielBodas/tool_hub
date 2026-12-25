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
    createRoot(document.getElementById("root")).render(<main className="p-3"><JobOfferEvaluatorModule previewExample/></main>);`,resolveDir:process.cwd(),loader:"tsx"},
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
let state={...createDecisionPreset(),offers:[{...createDecisionDemoOffers()[0],workModality:"presencial",officeDaysPerWeek:5,values:{...createDecisionDemoOffers()[0].values,c_telework:0}}],fuel:DEFAULT_FUEL_SETTINGS,mealSaving:3,gates:{minFixedAnnual:65000},revision:"1"};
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
 const detailNav=()=>page.getByRole("navigation",{name:"Secciones del detalle"});
 const section=async name=>detailNav().getByRole("button",{name,exact:true}).click();
 const fits=async(label)=>{
   const geometry=await page.locator("dialog[open] [data-editor-body]").evaluate(el=>({visible:el.clientHeight,content:el.scrollHeight}));
   assert.ok(geometry.content<=geometry.visible+2,label+": "+JSON.stringify(geometry));
   await overflow();
 };
 const overflow=async()=>{
   const geometry=await page.evaluate(()=>({w:innerWidth,doc:document.documentElement.scrollWidth,dialogs:[...document.querySelectorAll("dialog[open]")].map(d=>({w:d.clientWidth,s:d.scrollWidth}))}));
   assert.ok(geometry.doc<=geometry.w&&geometry.dialogs.every(d=>d.w>=d.s),JSON.stringify(geometry));
 };
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.getByRole("button",{name:"Nueva oferta",exact:true}).click();
 await page.getByLabel("Título del puesto").fill("Product Owner");
 await page.getByLabel("Empresa",{exact:true}).fill("Empresa ficticia");
 await page.getByRole("button",{name:"Candidatura",exact:true}).click();
 await page.getByRole("button",{name:"Añadir actividad",exact:true}).click();
 await page.getByLabel("Tipo de actividad").selectOption("applied");
 assert.ok(await page.getByLabel("Fecha de actividad").inputValue());
 await page.getByLabel("Fecha de actividad").fill("2026-12-01");
 await page.getByRole("button",{name:"Añadir al historial"}).click();
 const estimate=page.getByRole("region",{name:"Salario para mejorar mi puesto"});
 await estimate.getByText("Solo salario comparable.",{exact:false}).waitFor();
 await estimate.getByText("Con tu sueldo actual",{exact:false}).waitFor();
 assert.equal(await page.getByLabel("Rango anunciado: mínimo").count(),0);
 assert.equal(await page.getByLabel("Mi rango objetivo: mínimo").count(),0);
 await page.getByRole("button",{name:"Evaluación",exact:true}).click();
 await page.locator("summary").filter({hasText:"Tiempo y conciliación"}).click();
 await page.getByText("Híbrido",{exact:true}).click();
 await page.getByLabel("3 días de teletrabajo").locator("..").click();
 const liveEstimate=page.getByRole("region",{name:"Salario para mejorar mi puesto"});
 await liveEstimate.getByText("Con tu sueldo actual",{exact:false}).waitFor();
 const delta=await liveEstimate.getByText("Con tu sueldo actual",{exact:false}).locator("..").innerText();
 assert.match(delta,/\+\d/);
 await page.getByRole("button",{name:"Candidatura",exact:true}).click();
 await estimate.getByText("Con tu sueldo actual",{exact:false}).waitFor();
 assert.equal(await page.getByLabel("Enlace al anuncio").count(),0);
 assert.equal(await page.getByLabel("Descripción y condiciones de la oferta").count(),0);
 await overflow();
 await page.setViewportSize({width:320,height:680});await overflow();
 await page.setViewportSize({width:390,height:844});
 if(process.env.JOB_OPPORTUNITY_SCREENSHOT)await page.screenshot({path:process.env.JOB_OPPORTUNITY_SCREENSHOT});
 await page.getByRole("button",{name:"Guardar oferta"}).click();
 let card=page.locator("article").filter({hasText:"Empresa ficticia"});
 await card.getByRole("button",{name:"Actividad: Aplicado · esperando"}).waitFor();
 assert.equal(state.offers[1].application.targetSalary,undefined);
 assert.equal(state.offers[1].application.advertisedSalary,undefined);
 assert.equal(state.offers[1].values.c_salary_base,undefined);
 await card.getByRole("button",{name:"Ver detalle"}).click();
 await page.getByRole("region",{name:"Estimación de puntos"}).waitFor();
 await fits("Resumen iPhone");
 await page.setViewportSize({width:320,height:680});await fits("Resumen 320");
 const remove=page.getByRole("dialog").getByRole("button",{name:"Eliminar oferta"});
 assert.ok(await remove.isVisible());
 const footerLabels=await page.locator("dialog[open] footer button").evaluateAll(buttons=>buttons.map(button=>{
   const range=document.createRange(),text=[...button.childNodes].find(n=>n.nodeType===Node.TEXT_NODE);
   if(text)range.selectNodeContents(text);
   return {label:button.innerText.trim(),h:range.getBoundingClientRect().height,w:button.clientWidth,scroll:button.scrollWidth};
 }));
 assert.ok(footerLabels.every(x=>x.h<20&&x.w>=x.scroll),JSON.stringify(footerLabels));
 if(process.env.JOB_DETAIL_SCREENSHOT)await page.screenshot({path:process.env.JOB_DETAIL_SCREENSHOT});
 await section("Puntos");
 await page.getByRole("region",{name:"Puntos por grupo"}).waitFor();await fits("Grupos 320");
 await page.getByRole("button",{name:"Ver puntos de Retribución y beneficios"}).click();
 const pages=page.getByRole("navigation",{name:"Páginas de conceptos"});
 await pages.getByText("1–3 de",{exact:false}).waitFor();
 await pages.getByRole("button",{name:"Página siguiente"}).click();
 await pages.getByText("4–6 de",{exact:false}).waitFor();
 await page.getByRole("button",{name:"Todos los grupos"}).click();
 await section("Mínimos");
 await page.getByRole("region",{name:"Imprescindibles"}).waitFor();
 await fits("Mínimos 320");
 await section("Actividad");
 await page.getByRole("region",{name:"Historial de candidatura"}).waitFor();
 await fits("Actividad 320");
 await page.setViewportSize({width:390,height:844});
 await page.getByText("01/12/2026",{exact:true}).last().waitFor();
 await overflow();
 await page.getByRole("button",{name:"Cerrar editor"}).click();
 await card.getByRole("button",{name:"Actividad: Aplicado · esperando"}).click();
 const add=page.getByRole("button",{name:"Añadir actividad",exact:true});
 const addActivity=async (status,date,note)=>{
   await add.click();
   await page.getByLabel("Tipo de actividad").selectOption(status);
   await page.getByLabel("Fecha de actividad").fill(date);
   await page.getByLabel("Comentario de actividad").fill(note);
   await page.getByRole("button",{name:"Añadir al historial"}).click();
 };
 // Log a cancellation first and then an older interview. Neither replaces another.
 await addActivity("cancelled","2026-12-15","Vacante cancelada");
 await addActivity("hr_interview","2026-12-10","Entrevista inicial");
 await addActivity("technical_interview","2026-12-08","Entrevista técnica anterior");
 await page.getByRole("button",{name:"Guardar oferta"}).click();
 await card.getByRole("button",{name:"Actividad: Proceso cancelado"}).waitFor();
 assert.equal(state.offers[1].application.history.length,4);
 assert.equal(state.offers[1].status,"cancelled");
 await page.reload();
 await page.getByRole("button",{name:/^Cerradas/}).click();
 await card.getByRole("button",{name:"Actividad: Proceso cancelado"}).waitFor();
 await card.getByRole("button",{name:"Ver detalle"}).click();
 await section("Actividad");
 await page.getByRole("region",{name:"Historial de candidatura"}).waitFor();
 await page.getByText("Vacante cancelada",{exact:true}).waitFor();
 await page.getByText("Entrevista inicial",{exact:true}).waitFor();
 await fits("Historial paginado");
 const historyPage=page.getByRole("navigation",{name:"Páginas del historial"});
 await historyPage.getByRole("button",{name:"Página siguiente"}).click();
 await page.getByText("01/12/2026",{exact:true}).last().waitFor();
 await historyPage.getByRole("button",{name:"Página anterior"}).click();
 await page.getByText("Vacante cancelada",{exact:true}).waitFor();
 await overflow();
 await page.getByRole("button",{name:"Cerrar editor"}).click();
 await page.getByRole("button",{name:/^Actividad 4$/}).click();
 const global=page.getByRole("region",{name:"Actividad de todas las candidaturas"});
 await global.waitFor();
 assert.deepEqual(await global.locator("time").allTextContents(),["15/12/2026","10/12/2026","08/12/2026","01/12/2026"]);
 await overflow();
 await page.getByRole("button",{name:"Añadir candidatura de ejemplo"}).click();
 await page.getByText("Empresa ficticia · Digital",{exact:true}).waitFor();
 const demoCard=page.locator("article").filter({hasText:"Empresa ficticia · Digital"});
 await demoCard.getByText("Fijo para mejorar · estimado").waitFor();
 await demoCard.getByRole("button",{name:"Ver detalle"}).click();
 await page.getByRole("region",{name:"Salario para mejorar mi puesto"}).getByText("Máxima mejora con",{exact:false}).waitFor();
 await overflow();
 await page.getByRole("button",{name:"Cerrar editor"}).click();
 assert.equal(state.offers.filter(o=>o.id==="preview-job-opportunity-example").length,1);
 await page.reload();
 await page.getByText("Empresa ficticia · Digital",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Añadir candidatura de ejemplo"}).count(),0);
 await demoCard.getByRole("button",{name:"Ver detalle"}).click();
 await fits("Ejemplo resumen");
 await section("Actividad");
 await page.getByRole("dialog").getByRole("button",{name:"Eliminar oferta"}).click();
 const confirmation=page.getByRole("dialog",{name:"Eliminar oferta",exact:true});
 await confirmation.getByText("¿Eliminar esta oferta?").waitFor();
 await confirmation.getByText("Senior Product Owner · ejemplo",{exact:true}).waitFor();
 assert.equal(state.offers.filter(o=>o.id==="preview-job-opportunity-example").length,1);
 if(process.env.JOB_DELETE_SCREENSHOT)await page.screenshot({path:process.env.JOB_DELETE_SCREENSHOT});
 await confirmation.getByRole("button",{name:"Cancelar",exact:true}).click();
 await page.getByRole("region",{name:"Historial de candidatura"}).waitFor();
 await page.getByRole("dialog").getByRole("button",{name:"Editar oferta"}).click();
 const edit=page.getByRole("dialog",{name:"Editar oferta"});
 await edit.getByRole("button",{name:"Candidatura",exact:true}).waitFor();
 assert.equal(await edit.getByRole("button",{name:"Candidatura",exact:true}).getAttribute("aria-pressed"),"true");
 await edit.getByRole("button",{name:"Cancelar",exact:true}).click();
 await demoCard.getByRole("button",{name:"Ver detalle"}).click();
 await page.getByRole("dialog").getByRole("button",{name:"Eliminar oferta"}).click();
 await confirmation.getByRole("button",{name:"Eliminar oferta",exact:true}).click();
 await demoCard.waitFor({state:"detached"});
 assert.equal(state.offers.filter(o=>o.id==="preview-job-opportunity-example").length,0);
 await page.reload();
 await page.getByRole("button",{name:"Añadir candidatura de ejemplo"}).waitFor();
 const current=page.locator("article").filter({hasText:"Puesto actual (ejemplo)"});
 await current.getByRole("button",{name:"Ver detalle"}).click();
 assert.equal(await page.getByRole("dialog").getByRole("button",{name:"Eliminar oferta"}).count(),0);
 await fits("Referencia resumen");
 await page.getByRole("button",{name:"Cerrar editor"}).click();
 assert.deepEqual(errors,[]);
 console.log("Opportunity UI: automatic salary range, points, unordered activities, cancellation, global history, example, tabbed detail, pagination, deletion confirmation and persistence, no scroll and mobile widths passed.");
} finally {await browser.close();await new Promise(r=>server.close(r))}
