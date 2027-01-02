// Isolated UI test. All requests are intercepted; no MongoDB or production data.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { applyMutation, balances, empty, today, validateMutation } from "../../src/modules/couple-balance/model.ts";

const out = await mkdtemp(join(tmpdir(), "couple-balance-qa-"));
await build({ stdin: { contents: `import {createRoot} from "react-dom/client"; import {CoupleBalanceModule} from "./src/modules/couple-balance/CoupleBalanceModule";
createRoot(document.getElementById("root")).render(<><header className="fixture-header">ToolHub · PayPong</header><main id="app-workspace"><div className="tool-opening-content"><CoupleBalanceModule/></div></main></>);`, resolveDir: process.cwd(), loader:"tsx" }, bundle: true, jsx:"automatic", outfile:join(out,"app.js"),
plugins:[{name:"isolated-workspace",setup(b){b.onResolve({filter:/^@\/components\/WorkspaceProvider$/},()=>({path:"workspace",namespace:"fixture"}));b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:'export function useWorkspace(){return {scopedFetch:fetch,readOnly:false,mode:location.pathname==="/individual"?"individual":"shared"}}',loader:"js"}));}}] });
const globalCSS = (await readFile("src/app/globals.css","utf8")).replace(/@import "tailwindcss";/,"");
const baseCSS = `*{box-sizing:border-box}body{margin:0;--font-geist-sans:system-ui}button,input{font:inherit}button{border:0;background:none;color:inherit}p,h2,fieldset,legend{margin:0}input{border:0;background:none;color:inherit}.fixture-header{flex:none;height:var(--app-header-height);padding:.5rem;background:var(--card)}#root,#app-workspace,.tool-opening-content{display:flex;flex-direction:column;flex:1;min-height:0}#root{height:100dvh}`;
const server = createServer(async (req,res)=>{
  if (req.url === "/app.js" || req.url === "/app.css") {
    res.setHeader("Content-Type",req.url.endsWith(".js")?"text/javascript":"text/css");
    res.end(await readFile(join(out,req.url.slice(1))));return;
  }
  res.setHeader("Content-Type","text/html");
  res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>${globalCSS}${baseCSS}</style><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script>`);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined});
let snapshot = empty();
try {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:"es-ES"});
  const errors = [];
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/api/couple-balance", async route=>{
    if(route.request().method()==="GET") return route.fulfill({json:snapshot});
    const mutation = validateMutation(route.request().postDataJSON());
    assert.ok(mutation);
    const next = applyMutation(snapshot,mutation,randomUUID());
    if(!next) return route.fulfill({status:409,json:{error:"Los movimientos han cambiado."}});
    snapshot=next;
    await route.fulfill({json:snapshot});
  });
  const button = name => page.getByRole("button",{name,exact:true});
  const dialog = () => page.getByRole("dialog");
  const accountGroup = label => dialog().getByRole("group",{name:label,exact:true});
  const chooseAccount = (label,name) => accountGroup(label).getByRole("radio",{name,exact:true}).check();
  const selectValue = (label,value) => accountGroup(label).locator('input[type=radio][value="'+value+'"]').check();
  const screenshot = async name => {
    if(!process.env.COUPLE_FORM_SCREENSHOT)return;
    // Do not capture intermediate colors while switching themes or choices.
    await page.waitForFunction(()=>[...document.querySelectorAll("dialog[open] .cd-choice-option")].every(el=>el.getAnimations({subtree:true}).every(a=>a.playState!=="running")));
    await page.screenshot({path:process.env.COUPLE_FORM_SCREENSHOT.replace("-form.png","-"+name+".png"),animations:"disabled"});
  };
  const screens = [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1440,height:900}];
  await page.goto(origin);
  await button("Nuevo gasto").waitFor();
  await button("Ver balance de cuentas").click();
  await button("Configurar nombres").click();
  await dialog().getByLabel("Persona 1").fill("Alex");
  await dialog().getByLabel("Persona 2").fill("Sam");
  await button("Guardar nombres").click();
  await dialog().waitFor({state:"hidden"});
  const geometry = async()=>page.evaluate(()=>({w:document.documentElement.scrollWidth,vw:innerWidth,h:document.documentElement.scrollHeight,vh:innerHeight,dialogs:[...document.querySelectorAll("dialog[open],dialog[open] .cd-sheet-body")].map(d=>({w:d.clientWidth,s:d.scrollWidth}))}));
  const fits = async()=>{const g=await geometry();assert.ok(g.w<=g.vw+1&&g.h<=g.vh+1&&g.dialogs.every(d=>d.s<=d.w+1),JSON.stringify(g));};
  // Verify geometry in every modal, not only the entry form. Validate routes
  // have a bounded gap on both sides of their arrow, and segments align.
  const layout = async () => {
    // Mobile viewport resize events and the sheet's visualViewport listener
    // are asynchronous. Inspect the final layout, not the previous height.
    await page.waitForFunction(()=>{
      const sheet=document.querySelector("dialog[open]");
      const vv=window.visualViewport;
      if(!sheet||!vv||vv.scale>1.05)return true;
      return Math.abs(vv.height-innerHeight)<2 &&
        Math.abs(parseFloat(sheet.style.getPropertyValue("--cd-dialog-height"))-(vv.height-24))<1 &&
        Math.abs(parseFloat(sheet.style.getPropertyValue("--cd-dialog-center"))-(vv.offsetTop+vv.height/2))<1;
    });
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await fits();
    const issues = await page.evaluate(()=>{
      const issues=[];
      const rect=e=>e.getBoundingClientRect();
      for(const total of document.querySelectorAll(".cd-pending,dialog[open] .cd-global-total strong")){
        const r=document.createRange();r.selectNodeContents(total);
        const text=r.getBoundingClientRect(),box=rect(total);
        if(r.getClientRects().length!==1||text.width>box.width+1) issues.push("Total wraps or overflows: "+total.textContent);
      }
      const net=document.querySelector(".cd-balance-trigger");
      if(net&&net.scrollWidth>net.clientWidth+1)issues.push("Balance header overflows");
      for(const row of document.querySelectorAll("dialog[open] .cd-choice-row")) {
        const options=[...row.querySelectorAll(".cd-choice-option")].map(rect);
        if(options.some(r=>Math.abs(r.width-options[0].width)>1||r.height<43) || options.some(r=>options.some(other=>Math.abs(r.top-other.top)<1&&Math.abs(r.height-other.height)>1))) issues.push("Unequal account options");
        const avatars=[...row.querySelectorAll(".cd-avatar")].map(rect);
        if(row.dataset.options==="3"&&avatars.some(r=>Math.abs(r.top-avatars[0].top)>1))issues.push("Misaligned avatars");
      }
      for(const group of document.querySelectorAll("dialog[open] .cd-method-options")) {
        const segments=[...group.querySelectorAll(".cd-method-option")].map(rect);
        if(segments.some(r=>Math.abs(r.width-segments[0].width)>1||Math.abs(r.height-segments[0].height)>1)) issues.push("Unequal payment method segments");
      }
      for(const route of document.querySelectorAll("dialog[open] .cd-route")) {
        const [from,arrow,to]=[...route.children].map(rect);
        if(arrow.left-from.right>9||to.left-arrow.right>9||arrow.left<from.right-1||to.left<arrow.right-1)issues.push("Transfer route has excessive gap or overlap");
        if(Math.abs((from.top+from.height/2)-(arrow.top+arrow.height/2))>1||Math.abs((to.top+to.height/2)-(arrow.top+arrow.height/2))>1)issues.push("Transfer items misaligned");
      }
      for(const el of document.querySelectorAll("dialog[open] .cd-choice-option,dialog[open] .cd-transfer,dialog[open] .cd-detail-summary,dialog[open] .cd-global-total,dialog[open] .cd-form-actions,dialog[open] .cd-account,dialog[open] .cd-detail-top,dialog[open] .cd-contribution-breakdown,dialog[open] .cd-contribution-person,dialog[open] .cd-settlement-result,dialog[open] .cd-settlement-values > div,dialog[open] .cd-settlement-summary,dialog[open] .cd-settlement-result-head,dialog[open] .cd-settlement-status,dialog[open] .cd-method-option,dialog[open] .cd-global-payment,dialog[open] .cd-global-line,dialog[open] .cd-global-controls,dialog[open] .cd-global-result,dialog[open] .cd-global-modebar,dialog[open] .cd-global-minimum-switch,dialog[open] .cd-global-method-buttons,dialog[open] .cd-global-plan-area,dialog[open] .cd-global-total-input,dialog[open] .cd-global-actual-row,dialog[open] .cd-global-allocation-row,dialog[open] .cd-global-deposit-line,dialog[open] .cd-global-breakdown-status")) {
        if(el.scrollWidth>el.clientWidth+1) issues.push("Overflow: "+(el.className || el.parentElement?.className)+" ("+el.scrollWidth+" > "+el.clientWidth+")");
      }
      for(const target of document.querySelectorAll("dialog[open] .cd-contribution-person .cd-route-party:last-child > span:last-child")){
        const r=document.createRange();r.selectNodeContents(target);
        if(r.getClientRects().length!==1||r.getBoundingClientRect().width>target.getBoundingClientRect().width+1) issues.push("Joint destination wraps: "+target.textContent);
      }
      for(const stage of document.querySelectorAll("dialog[open] .cd-global-plan-area")){
        if(stage.scrollHeight>stage.clientHeight+1) issues.push("Transfer stage requires internal scrolling");
      }
      for(const methods of document.querySelectorAll("dialog[open] .cd-global-method-buttons")){
        const buttons=[...methods.querySelectorAll("button")];
        if(buttons.length!==2||buttons.filter(b=>b.getAttribute("aria-pressed")==="true").length!==1)issues.push("Invalid visible payment methods");
        if(Math.abs(rect(buttons[0]).width-rect(buttons[1]).width)>1)issues.push("Unequal direct payment buttons");
      }
      const global=document.querySelector("dialog[open]:has(.cd-global-plan-area)");
      if(global){
        if(global.querySelector("select"))issues.push("Global payment method unexpectedly uses a dropdown");
        const body=global.querySelector(".cd-sheet-body");
        if(innerHeight>=568&&innerWidth<=430&&(rect(global).height>500||body.scrollHeight>body.clientHeight+1))issues.push("Global modal not compact enough for one glance: "+innerWidth+"x"+innerHeight+", dialog="+rect(global).height+", body="+body.scrollHeight+"/"+body.clientHeight+", limit="+global.style.getPropertyValue("--cd-dialog-height"));
      }
      for(const row of document.querySelectorAll("dialog[open] .cd-global-plan-area[data-count='2'] .cd-global-payment")){
        const method=row.querySelector(".cd-global-method-buttons"),field=row.querySelector(".cd-global-row-amount");
        const route=row.querySelector(".cd-global-result"),line=row.querySelector(".cd-global-line");
        if(method&&field){const a=rect(method),b=rect(field),r=rect(route),l=rect(line),c=rect(row.querySelector(".cd-global-include"));
          if(a.top<b.bottom-1||Math.abs(a.right-l.right)>1||Math.abs(b.right-l.right)>1||Math.abs(r.top-b.top)>1||a.left-c.right>9||Math.abs(a.top-c.top)>1)issues.push("Global transfer amount or dedicated method row misaligned");
        }
      }
      if(global){
        const toggle=global.querySelector(".cd-global-minimum-switch");
        if(toggle?.innerText.trim()!=="Simplificar transferencias")issues.push("Simplification switch contains redundant text");
        const total=global.querySelector(".cd-global-total-input .cd-global-row-amount");
        if(total){
          const t=rect(total);
          for(const cell of global.querySelectorAll(".cd-global-actual-amount")){
            const a=rect(cell);
            if(Math.abs(a.left-t.left)>1||Math.abs(a.right-t.right)>1)issues.push("Simplified transfer amounts do not share the total column");
            if(cell.scrollWidth>cell.clientWidth+1)issues.push("Simplified transfer amount overflows");
          }
        }
      }
      if(global){
        const form=global.querySelector(".cd-global-form"),submit=global.querySelector("button[type=submit]");
        if(submit&&Math.abs(rect(form).width-rect(submit).width)>1)issues.push("Global primary action differs from other PayPong modals");
      }
      for(const el of document.querySelectorAll("dialog[open] .cd-settlement-values > div,dialog[open] .cd-settlement-summary,dialog[open] .cd-settlement-result-head")) {
        if(el.scrollHeight>el.clientHeight+1) issues.push("Vertical overflow: "+(el.className || el.parentElement?.className)+" ("+el.scrollHeight+" > "+el.clientHeight+")");
      }
      return issues;
    });
    assert.deepEqual(issues,[]);
  };
  const checkModal = async(name,allSizes=false) => {
    if(allSizes)for(const size of screens){await page.setViewportSize(size);await layout();}
    await page.setViewportSize({width:390,height:844});
    await layout();
    await screenshot(name);
  };
  // Account selection must not change the modal dimensions or the save
  // button's position in the scrollable form. A mobile browser may scroll a
  // radio into view, so measure the button relative to the scroll content.
  const entryGeometry = () => page.evaluate(() => {
    const modal=document.querySelector("dialog[open]");
    const body=modal.querySelector(".cd-sheet-body");
    const form=modal.querySelector("form");
    const submit=modal.querySelector("button[type=submit]");
    const r=modal.getBoundingClientRect(),b=body.getBoundingClientRect(),f=form.getBoundingClientRect(),s=submit.getBoundingClientRect();
    return [r.x,r.y,r.width,r.height,body.scrollHeight,f.height,s.y-b.y+body.scrollTop,s.height];
  });
  const stable = async(before,label) => {
    const after=await entryGeometry();
    assert.ok(after.every((value,i)=>Math.abs(value-before[i])<1.1),label+" moved the entry form: "+JSON.stringify({before,after}));
    await layout();
  };
  const waitForCentered = () => page.waitForFunction(()=>{
    const r=document.querySelector("dialog[open]").getBoundingClientRect();
    return Math.abs(r.x+r.width/2-innerWidth/2)<3&&Math.abs(r.y+r.height/2-innerHeight/2)<3&&r.top>=10&&r.bottom<=innerHeight-10;
  });
  // The dialog must stay centered, inset from the viewport edges, and
  // scroll internally even in a short landscape or compact phone viewport.
  await button("Nuevo gasto").click();
  for(const size of [{width:390,height:844},{width:320,height:568},{width:844,height:390},{width:1440,height:900}]) {
    await page.setViewportSize(size);
    await page.waitForFunction(()=>{
      const r=document.querySelector("dialog[open]").getBoundingClientRect();
      return Math.abs(r.x+r.width/2-innerWidth/2)<3 && Math.abs(r.y+r.height/2-innerHeight/2)<3 && r.top>=10 && r.bottom<=innerHeight-10 && r.left>=10 && r.right<=innerWidth-10;
    });
    await layout();
    await button("Guardar gasto").scrollIntoViewIfNeeded();
    assert.ok(await button("Guardar gasto").isVisible());
  }
  await button("Cerrar").click();
  await page.setViewportSize({width:390,height:844});
  // The expense form is dedicated to expenses; typing or normalizing an
  // amount must not resize its input or displace the currency suffix.
  await button("Nuevo gasto").click();
  assert.equal(await dialog().getByRole("button",{name:"Devolución",exact:true}).count(),0);
  const amount=dialog().getByLabel("Importe (€)");
  const fieldBefore=await amount.boundingBox();
  await amount.fill("1234.5");
  await dialog().getByLabel("Concepto").click();
  assert.equal(await amount.inputValue(),"1234,50");
  const fieldAfter=await amount.boundingBox();
  assert.ok(Math.abs(fieldAfter.width-fieldBefore.width)<1);
  assert.equal(await dialog().locator(".cd-note").count(),0);
  // Try first selection, completing the pair, changing the choice, and a
  // conflicting selection which resets the opposite group, in each viewport.
  for(const size of screens) {
    await page.setViewportSize(size);
    await waitForCentered();
    const before=await entryGeometry();
    await selectValue("¿Quién pagó?","first");
    await stable(before,"First payer");
    await selectValue("¿A quién correspondía?","joint");
    await stable(before,"Completing account pair");
    await selectValue("¿Quién pagó?","second");
    await stable(before,"Changing payer");
    await selectValue("¿Quién pagó?","joint");
    assert.equal(await accountGroup("¿A quién correspondía?").locator("input:checked").count(),0);
    await stable(before,"Clearing a conflicting destination");
    await selectValue("¿A quién correspondía?","second");
    await stable(before,"Selecting a new destination");
    assert.equal(await dialog().locator(".cd-choice-option[data-selected=true]").count(),2);
  }
  await page.setViewportSize({width:390,height:844});
  await waitForCentered();
  await dialog().getByLabel("Concepto").fill("Compra compartida");
  await chooseAccount("¿Quién pagó?","Alex");
  await chooseAccount("¿A quién correspondía?","Conjunta");
  await page.waitForFunction(()=>{
    const selected=[...document.querySelectorAll("dialog[open] .cd-choice-option[data-selected=true]")];
    return selected.length===2&&selected.every(el=>getComputedStyle(el.querySelector(".cd-choice-check")).opacity==="1");
  });
  await screenshot("selection");
  await page.emulateMedia({colorScheme:"dark"});
  await page.waitForFunction(()=>{
    const selected=document.querySelector("dialog[open] .cd-choice-option[data-selected=true]");
    const unselected=document.querySelector("dialog[open] .cd-choice-option[data-selected=false]");
    const save=document.querySelector("dialog[open] button[type=submit]");
    const field=document.querySelector("dialog[open] .cd-form > label input");
    return getComputedStyle(selected).backgroundColor===getComputedStyle(save).backgroundColor&&getComputedStyle(unselected).backgroundColor===getComputedStyle(field).backgroundColor;
  });
  await screenshot("selection-dark");
  await page.emulateMedia({colorScheme:"light"});
  await button("Cerrar").click();
  // PayPong uses the exact shared primary and surface tokens, not a bespoke palette.
  for(const scheme of ["light","dark"]) {
    await page.emulateMedia({colorScheme:scheme});
    const colors=await page.locator(".cd-workspace").evaluate(el=>{
      const style=getComputedStyle(el);
      return ["--cd-cta","--primary","--cd-surface","--card"].map(key=>style.getPropertyValue(key).trim());
    });
    assert.equal(colors[0],colors[1]);assert.equal(colors[2],colors[3]);
  }
  await page.emulateMedia({colorScheme:"light"});
  const addExpense=async(concept,amount,from="Alex",to="Conjunta")=>{
    await button("Nuevo gasto").click();
    await dialog().getByLabel("Concepto").fill(concept);
    await dialog().getByLabel("Importe (€)").fill(amount);
    await chooseAccount("¿Quién pagó?",from);
    await chooseAccount("¿A quién correspondía?",to);
    await layout();
    if(process.env.COUPLE_FORM_SCREENSHOT)await page.screenshot({path:process.env.COUPLE_FORM_SCREENSHOT});
    await button("Guardar gasto").click();
    await dialog().waitFor({state:"hidden"});
    await page.getByText(concept,{exact:true}).waitFor();
  };
  await addExpense("Supermercado","60,00");
  await addExpense("Farmacia","20,00");
  assert.equal(snapshot.movements[0].cents,6000);
  const target=snapshot.movements[1].id;
  await button("Liquidar Farmacia").click();
  assert.equal(await dialog().getByLabel("Importe (€)").inputValue(),"20,00");
  await checkModal("individual",true);
  await dialog().getByLabel("Importe (€)").fill("21,00");
  await button("Guardar pago").click();
  await dialog().getByRole("alert").waitFor();
  assert.equal(snapshot.movements.length,2);
  await dialog().getByLabel("Importe (€)").fill("5,00");
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.equal(snapshot.movements[2].expenseId,target);
  assert.equal(snapshot.movements[2].cents,500);
  await page.getByRole("progressbar",{name:"Importe liquidado"}).waitFor();
  assert.equal(await page.getByRole("progressbar").getAttribute("aria-valuenow"),"500");
  assert.equal(await page.locator('.cd-movement[data-status="partial"] .cd-movement-amount').textContent(),"15,00 €");
  // Visual review at the actual iPhone-sized viewport with active expenses,
  // not just an empty or completed ledger.
  for(const size of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1440,height:900}]) {
    await page.setViewportSize(size);await fits();
    const usable=await page.locator(".cd-history").boundingBox();
    assert.ok(usable && usable.height>=size.height*.60, "Ledger must use at least 60% of the viewport: "+JSON.stringify(size));
  }
  if(process.env.COUPLE_DESKTOP_SCREENSHOT)await page.screenshot({path:process.env.COUPLE_DESKTOP_SCREENSHOT});
  await page.setViewportSize({width:390,height:844});
  if(process.env.COUPLE_SCREENSHOT)await page.screenshot({path:process.env.COUPLE_SCREENSHOT});
  if(process.env.COUPLE_DARK_SCREENSHOT){await page.emulateMedia({colorScheme:"dark"});await page.screenshot({path:process.env.COUPLE_DARK_SCREENSHOT});await page.emulateMedia({colorScheme:"light"});}
  await button("Liquidar Farmacia").click();
  assert.equal(await dialog().getByLabel("Importe (€)").inputValue(),"15,00");
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.equal(snapshot.movements[3].expenseId,target);
  assert.equal(await button("Liquidar Farmacia").count(),0);
  await button("Liquidar Supermercado").waitFor();
  // Selected expense has disappeared from Pending; original expense and both
  // linked payments remain in the history and its detail.
  await button("Historial").click();
  await button("Ver Farmacia").click();
  await dialog().getByRole("button",{name:/Pago individual/}).first().waitFor();
  await checkModal("detail",true);
  assert.equal(await dialog().getByRole("button",{name:/Pago individual/}).count(),2);
  await button("Cerrar").click();
  await page.getByRole("button",{name:/^Pendientes/}).click();
  await button("Liquidación global").click();
  await checkModal("global",true);
  const singleSimplify=dialog().getByRole("switch",{name:"Simplificar transferencias"});
  for(const size of screens) {
    await page.setViewportSize(size);
    await waitForCentered();
    const before=await entryGeometry();
    await singleSimplify.click();
    assert.equal(await dialog().getByLabel("Total simplificado a la conjunta (€)").inputValue(),"60,00");
    assert.equal(await dialog().locator("[data-actual-transfer]").count(),1);
    await stable(before,"Single-debt simplification");
    await singleSimplify.click();
    await stable(before,"Return to single direct payment");
  }
  await page.setViewportSize({width:390,height:844});
  const globalDirectAmount=()=>dialog().getByLabel("Importe Conjunta a Alex (€)",{exact:true});
  assert.equal(await globalDirectAmount().inputValue(),"60,00");
  await globalDirectAmount().fill("25,00");
  await button("Registrar pago").click();
  await page.waitForFunction(()=>document.querySelector('dialog[open] input[aria-label="Importe Conjunta a Alex (€)"]')?.value==="35,00");
  assert.equal(snapshot.movements[4].cents,2500);
  assert.equal(snapshot.movements[4].expenseId,undefined);
  assert.equal(await globalDirectAmount().inputValue(),"35,00");
  await button("Registrar pago").click();
  await dialog().getByText("Todo compensado").waitFor();
  await checkModal("global-zero");
  await button("Cerrar").click();
  await page.getByText("Sin gastos pendientes").waitFor();
  await page.reload();
  await page.getByText("Sin gastos pendientes").waitFor();
  assert.equal(snapshot.movements.length,6);
  await button("Historial").click();
  await button("Ver Supermercado").waitFor();
  assert.ok(await page.locator(".cd-row-detail").count()>0);
  assert.equal(await page.locator(".cd-row-pay").count(),0);
  const detailWidth=await page.locator(".cd-row-detail").first().boundingBox();
  assert.ok(detailWidth.width<=28);
  for(const size of [{width:320,height:568},{width:390,height:844},{width:1440,height:900}]) {await page.setViewportSize(size);await fits();}
  await page.setViewportSize({width:390,height:844});
  if(process.env.COUPLE_HISTORY_SCREENSHOT)await page.screenshot({path:process.env.COUPLE_HISTORY_SCREENSHOT});
  // Deleting an actual linked payment reopens only its original expense.
  await button("Ver Farmacia").click();
  assert.equal(await dialog().getByRole("button",{name:"Eliminar",exact:true}).isEnabled(),false);
  await dialog().getByRole("button",{name:/Pago individual/}).first().click();
  await checkModal("payment-detail",true);
  await button("Editar").click();
  await checkModal("edit-payment",true);
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  await button("Ver Farmacia").click();
  await dialog().getByRole("button",{name:/Pago individual/}).first().click();
  await button("Eliminar").click();
  await checkModal("delete",true);
  await button("Eliminar").click();
  await dialog().waitFor({state:"hidden"});
  assert.equal(snapshot.movements.length,5);
  await page.getByRole("button",{name:/^Pendientes/}).click();
  await button("Liquidar Farmacia").waitFor();
  assert.equal(await button("Liquidar Supermercado").count(),0);
  // Enter a single total and calculate both deposits, preserving partial payments.
  snapshot={...empty(),names:snapshot.names,revision:randomUUID()};
  await page.reload();
  await button("Nuevo gasto").waitFor();
  // Reproduce the reported 150 EUR debt: the joint option opens with the
  // minimum total (300), then recalculates both shares for any edited total.
  await addExpense("Amazon","150,00","Alex","Sam");
  await button("Liquidar Amazon").click();
  await selectValue("Forma de pago","joint-contributions");
  const defaultJointTotal=()=>dialog().getByLabel("Aportación total a la conjunta (€)",{exact:true});
  const defaultJointResult=()=>dialog().getByLabel("Resultado del pago");
  const defaultPlanCell=account=>dialog().locator('.cd-settlement-values [data-contribution="'+account+'"]');
  assert.equal(await defaultJointTotal().inputValue(),"300,00");
  assert.match(await defaultPlanCell("second").innerText(),/300,00/);
  assert.match(await defaultPlanCell("first").innerText(),/0,00/);
  assert.match(await defaultJointResult().innerText(),/Compensa\s+150,00/);
  assert.match(await defaultJointResult().innerText(),/Restan\s+0,00/);
  await checkModal("joint-default",true);
  const presetGeometry=await entryGeometry();
  await defaultJointTotal().fill("400,00");
  await stable(presetGeometry,"Larger deposit");
  assert.match(await defaultPlanCell("second").innerText(),/350,00/);
  assert.match(await defaultPlanCell("first").innerText(),/50,00/);
  assert.match(await defaultJointResult().innerText(),/Compensa\s+150,00/);
  await defaultJointTotal().fill("200,00");
  await stable(presetGeometry,"Smaller deposit");
  assert.match(await defaultPlanCell("second").innerText(),/200,00/);
  assert.match(await defaultPlanCell("first").innerText(),/0,00/);
  assert.match(await defaultJointResult().innerText(),/Compensa\s+100,00/);
  assert.match(await defaultJointResult().innerText(),/Restan\s+50,00/);
  await selectValue("Forma de pago","direct");
  await selectValue("Forma de pago","joint-contributions");
  assert.equal(await defaultJointTotal().inputValue(),"200,00");
  await defaultJointTotal().fill("300,00");
  assert.match(await defaultJointResult().innerText(),/Compensa\s+150,00/);
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.equal(snapshot.movements.at(-1).cents,30000);
  assert.equal(snapshot.movements.at(-1).counterpartyCents,0);
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  snapshot={...empty(),names:snapshot.names,revision:randomUUID()};
  await page.reload();
  await button("Nuevo gasto").waitFor();
  await addExpense("Compra personal adelantada","20,00","Alex","Sam");
  await button("Liquidar Compra personal adelantada").click();
  assert.equal(await accountGroup("Forma de pago").getByRole("radio").count(),2);
  await dialog().getByLabel("Sam debe a Alex").waitFor();
  const totalInput=()=>dialog().getByLabel("Aportación total a la conjunta (€)",{exact:true});
  const targetInput=()=>dialog().getByLabel("Importe a liquidar (€)",{exact:true});
  const planCell=account=>dialog().locator('.cd-settlement-values [data-contribution="'+account+'"]');
  const results=()=>dialog().getByLabel("Resultado del pago");
  // The date sits alongside the amount on a normal mobile viewport, and
  // both types of settlement preserve the same form geometry at every size.
  const checkDateAlignment=async size=>{
    if(size.width<=365)return;
    const [amount,date]=await Promise.all([dialog().locator(".cd-settlement-entry-fields > label").first().boundingBox(),dialog().locator(".cd-settlement-entry-fields > label").last().boundingBox()]);
    assert.ok(Math.abs(amount.y-date.y)<1.1&&Math.abs(amount.height-date.height)<2&&date.x>=amount.x+amount.width,"Date misaligned with amount");
  };
  for(const size of screens) {
    await page.setViewportSize(size);
    await waitForCentered();
    const before=await entryGeometry();
    await checkDateAlignment(size);
    await selectValue("Forma de pago","joint-contributions");
    await stable(before,"Direct to joint account");
    await checkDateAlignment(size);
    await totalInput().fill("100,00");
    await stable(before,"Filling total joint contribution");
    assert.match(await planCell("second").innerText(),/70,00/);
    assert.match(await planCell("first").innerText(),/30,00/);
    assert.match(await results().innerText(),/Sin deuda: 50,00/);
    assert.match(await results().innerText(),/Debéis ingresar/);
    await selectValue("Forma de pago","direct");
    await stable(before,"Joint account to direct payment");
  }
  await page.setViewportSize({width:390,height:844});
  await waitForCentered();
  await screenshot("direct-payment");
  const directGeometry=await entryGeometry();
  await selectValue("Forma de pago","joint-contributions");
  await stable(directGeometry,"Direct to joint deposit");
  assert.equal(await totalInput().inputValue(),"100,00");
  assert.equal(await targetInput().inputValue(),"20,00");
  await totalInput().fill("20,00");
  await stable(directGeometry,"Automatically capped one-sided deposit");
  assert.match(await planCell("second").innerText(),/20,00/);
  assert.match(await planCell("first").innerText(),/0,00/);
  assert.match(await results().innerText(),/Compensa\s+10,00/);
  assert.match(await results().innerText(),/Restan\s+10,00/);
  await checkModal("joint-extra",true);
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.equal(snapshot.movements.at(-1).cents,2000);
  assert.equal(snapshot.movements.at(-1).counterpartyCents,0);
  assert.equal(snapshot.movements.at(-1).jointMode,"joint-contributions");
  assert.equal(snapshot.movements.at(-1).creditedTo,"first");
  assert.deepEqual(balances(snapshot.movements),{first:1000,second:-1000,joint:0});
  // A zero second deposit must not be presented as a second actual transfer.
  const oneSidedId=snapshot.movements.at(-1).id;
  await button("Historial").click();
  assert.equal(await page.locator('[data-movement-id="'+oneSidedId+'"] .cd-movement-parties').innerText(),"Sam → Conjunta");
  await button("Ver Liquidación: Compra personal adelantada").click();
  await checkModal("joint-single-detail",true);
  assert.equal(await dialog().getByLabel("Sam a Conjunta",{exact:true}).count(),1);
  assert.equal(await dialog().getByLabel("Alex a Conjunta",{exact:true}).count(),0);
  assert.match(await dialog().locator('[data-contribution="first"]').innerText(),/Alex\s+Sin ingreso\s+0,00/);
  await button("Cerrar").click();
  await page.getByRole("button",{name:/^Pendientes/}).click();
  await button("Liquidar Compra personal adelantada").click();
  assert.equal(await dialog().getByLabel("Importe (€)").inputValue(),"10,00");
  await button("Guardar pago").click();
  await page.getByText("Sin gastos pendientes").waitFor();
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});

  await addExpense("Aportaciones a la conjunta","20,00","Alex","Sam");
  await button("Liquidar Aportaciones a la conjunta").click();
  await selectValue("Forma de pago","joint-contributions");
  assert.equal(await totalInput().inputValue(),"40,00");
  assert.equal(await targetInput().inputValue(),"20,00");
  const jointGeometry=await entryGeometry();
  await totalInput().fill("0,00");
  await button("Guardar pago").click();
  await dialog().getByRole("alert").waitFor();
  await stable(jointGeometry,"Invalid total validation feedback");
  assert.deepEqual(balances(snapshot.movements),{first:2000,second:-2000,joint:0});
  await totalInput().fill("100,00");
  await targetInput().fill("21,00");
  await button("Guardar pago").click();
  await dialog().getByRole("alert").waitFor();
  await stable(jointGeometry,"Overpayment validation feedback");
  await targetInput().fill("5,00");
  await stable(jointGeometry,"Voluntary partial settlement");
  assert.match(await planCell("second").innerText(),/55,00/);
  assert.match(await planCell("first").innerText(),/45,00/);
  assert.match(await results().innerText(),/Compensa\s+5,00/);
  assert.match(await results().innerText(),/Restan\s+15,00/);
  await targetInput().fill("20,00");
  await stable(jointGeometry,"Two-sided deposit calculation");
  assert.match(await planCell("second").innerText(),/70,00/);
  assert.match(await planCell("first").innerText(),/30,00/);
  assert.match(await results().innerText(),/Compensa\s+20,00/);
  assert.match(await results().innerText(),/Restan\s+0,00/);
  await checkModal("joint-payment",true);
  await page.emulateMedia({colorScheme:"dark"});
  await layout();
  await screenshot("joint-payment-dark");
  await page.emulateMedia({colorScheme:"light"});
  // Regression for the reported example: 50 + 10 goes into the joint account,
  // but only 20 of personal debt is settled. Both actual payments are shown.
  await totalInput().fill("60,00");
  assert.match(await planCell("second").innerText(),/50,00/);
  assert.match(await planCell("first").innerText(),/10,00/);
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.equal(snapshot.movements.at(-1).cents,5000);
  assert.equal(snapshot.movements.at(-1).counterpartyCents,1000);
  assert.equal(snapshot.movements.at(-1).jointMode,"joint-contributions");
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  const twoSidedId=snapshot.movements.at(-1).id;
  await button("Historial").click();
  assert.equal(await page.locator('[data-movement-id="'+twoSidedId+'"] .cd-movement-parties').innerText(),"Sam y Alex → Conjunta");
  await button("Ver Liquidación: Aportaciones a la conjunta").click();
  await checkModal("adjusted-detail",true);
  const jointDetail=dialog().getByLabel("Ingresos en la conjunta");
  assert.equal(await jointDetail.getByLabel("Sam a Conjunta",{exact:true}).count(),1);
  assert.equal(await jointDetail.getByLabel("Alex a Conjunta",{exact:true}).count(),1);
  assert.equal(await dialog().locator(".cd-route").count(),2);
  assert.match(await dialog().locator('[data-contribution="second"]').innerText(),/50,00/);
  assert.match(await dialog().locator('[data-contribution="first"]').innerText(),/10,00/);
  assert.match(await jointDetail.innerText(),/Total a la conjunta\s+60,00/);
  assert.match(await dialog().locator(".cd-detail-top").innerText(),/20,00.*\nLiquidado/);
  await page.emulateMedia({colorScheme:"dark"});
  await layout();
  await screenshot("joint-detail-dark");
  await page.emulateMedia({colorScheme:"light"});
  await button("Editar").click();
  assert.equal(await totalInput().inputValue(),"60,00");
  assert.equal(await targetInput().inputValue(),"20,00");
  assert.match(await planCell("second").innerText(),/50,00/);
  assert.match(await planCell("first").innerText(),/10,00/);
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});

  // Every debt has its own payment method and amount, no nested dialog.
  const globalCard=(from,to)=>dialog().getByRole("region",{name:from+" debe a "+to,exact:true});
  const personalCard=()=>globalCard("Sam","Alex");
  const jointCard=()=>globalCard("Conjunta","Alex");
  const globalAmount=(from,to,adjusted=false)=>dialog().getByLabel((adjusted?"Total a la conjunta":"Importe")+" "+from+" a "+to+" (€)",{exact:true});
  const globalCell=(card,account)=>card.locator('[data-contribution="'+account+'"]');
  const globalResult=card=>card.locator(".cd-global-result");
  const globalMethod=card=>card.getByRole("group",{name:/Forma de pago/});
  const selectedMethod=card=>globalMethod(card).locator('button[aria-pressed="true"]').getAttribute("data-method");
  const toggleMethod=async card=>{const method=await selectedMethod(card);await globalMethod(card).locator('button[data-method="'+(method==="direct"?"contributions":"direct")+'"]').click();};
  const simplify=()=>dialog().getByRole("switch",{name:"Simplificar transferencias"});
  const globalSummary=()=>dialog().getByLabel("Resultado de la liquidación");
  const globalDialogGeometry=()=>dialog().evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height,el.querySelector(".cd-sheet-body").scrollHeight]});
  // Measure the actual inner coordinates, not only the outer dialog. The
  // content may scroll in landscape while Playwright focuses a control, so
  // compare positions in the scrollable body's own coordinate system.
  const globalInnerGeometry=(routes=false)=>dialog().evaluate((el,withRoutes)=>{
    const body=el.querySelector(".cd-sheet-body"),origin=body.getBoundingClientRect();
    const geometry=node=>{const r=node.getBoundingClientRect();return [r.x-origin.x,r.y-origin.y+body.scrollTop,r.width,r.height];};
    const selectors=".cd-global-payment,.cd-global-result,.cd-global-controls,.cd-global-row-amount,.cd-global-method-buttons,.cd-global-method-option,.cd-global-include,.cd-global-result-note,.cd-global-breakdown-status,.cd-global-date,button[type=submit]";
    const fixed=[...el.querySelectorAll(selectors)].map(geometry);
    // Actual route names are allowed to change width, but the left edge
    // and baseline must remain fixed when a payment method changes.
    if(withRoutes)fixed.push(...[...el.querySelectorAll(".cd-global-route-row .cd-route")].map(node=>{const [x,y,,h]=geometry(node);return [x,y,h];}));
    return fixed;
  },routes);
  const assertGlobalFixed=async(before,label,routes=false)=>{
    const after=await globalInnerGeometry(routes);
    assert.ok(after.length===before.length&&after.every((row,i)=>row.every((v,j)=>Math.abs(v-before[i][j])<1.1)),label+" shifted inner controls: "+JSON.stringify({before,after}));
  };
  const globalAmountColumn=locator=>locator.evaluate(el=>{const r=el.getBoundingClientRect(),stage=el.closest(".cd-global-plan-area").getBoundingClientRect();return [r.left-stage.left,r.right-stage.left,r.width]});
  await addExpense("Global A","30,00","Alex","Sam");
  await addExpense("Global B","10,00","Sam","Alex");
  await button("Liquidación global").click();
  await toggleMethod(personalCard());
  assert.equal(await globalAmount("Sam","Alex",true).inputValue(),"40,00");
  await globalAmount("Sam","Alex",true).fill("100,00");
  assert.match(await globalCell(personalCard(),"second").innerText(),/70,00/);
  assert.match(await globalCell(personalCard(),"first").innerText(),/30,00/);
  assert.match(await globalSummary().innerText(),/Liquidáis\s+20,00/);
  assert.equal(await dialog().getByRole("dialog").count(),0);
  await button("Registrar pago").click();
  await dialog().getByText("Todo compensado").waitFor();
  await button("Cerrar").click();
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  await page.getByText("Sin gastos pendientes").waitFor();
  // Only the joint-account debt changes direction when its method changes.
  await addExpense("Adelanto de cuenta conjunta","40,00","Alex","Conjunta");
  await addExpense("Adelanto personal de 130","130,00","Alex","Sam");
  await button("Liquidación global").click();
  for(const size of screens) {
    await page.setViewportSize(size);
    await waitForCentered();
    await layout();
    const before=await globalDialogGeometry();
    const innerBefore=await globalInnerGeometry(true);
    await toggleMethod(jointCard());
    assert.equal(await selectedMethod(jointCard()),"contributions");
    assert.equal(await selectedMethod(personalCard()),"direct");
    assert.equal(await globalAmount("Conjunta","Alex",true).inputValue(),"40,00");
    assert.equal(await globalAmount("Sam","Alex").inputValue(),"130,00");
    assert.equal(await globalCell(jointCard(),"second").getByLabel("Sam a Conjunta",{exact:true}).count(),1);
    assert.match(await globalCell(jointCard(),"first").innerText(),/Alex no ingresa/);
    assert.equal(await globalResult(jointCard()).getByLabel("Sam a Conjunta",{exact:true}).count(),1);
    assert.equal(await globalResult(jointCard()).getByLabel("Conjunta a Alex",{exact:true}).count(),0);
    assert.equal(await globalResult(personalCard()).getByLabel("Sam a Alex",{exact:true}).count(),1);
    await layout();
    const after=await globalDialogGeometry();
    assert.ok(after.every((value,i)=>Math.abs(value-before[i])<1.1),"Global method moved the modal: "+JSON.stringify({before,after}));
    await assertGlobalFixed(innerBefore,"Reembolso → Sin retirar",true);
    await toggleMethod(jointCard());
    await assertGlobalFixed(innerBefore,"Sin retirar → Reembolso",true);
    await personalCard().getByRole("checkbox").uncheck();
    assert.equal(await button("Registrar pago").count(),1);
    assert.match(await globalSummary().innerText(),/Restan\s+130,00/);
    assert.ok((await globalDialogGeometry()).every((value,i)=>Math.abs(value-before[i])<1.1));
    await assertGlobalFixed(innerBefore,"Partial selection",true);
    await personalCard().getByRole("checkbox").check();
    await layout();
  }
  await page.setViewportSize({width:390,height:844});
  await toggleMethod(jointCard());
  await checkModal("global-adjusted",true);
  assert.equal(await dialog().locator(".cd-global-total-label[data-visible=true]").count(),0);
  await page.emulateMedia({colorScheme:"dark"});
  await screenshot("global-adjusted-dark");
  await page.emulateMedia({colorScheme:"light"});
  const splitControls=await globalInnerGeometry();
  await globalAmount("Conjunta","Alex",true).fill("140,00");
  await assertGlobalFixed(splitControls,"One contribution → two contributions");
  assert.match(await globalCell(jointCard(),"second").innerText(),/90,00/);
  assert.match(await globalCell(jointCard(),"first").innerText(),/50,00/);
  await checkModal("global-adjusted-split",true);
  assert.equal(await dialog().locator(".cd-global-total-label[data-visible=true]").count(),1);
  await globalAmount("Conjunta","Alex",true).fill("20,00");
  await assertGlobalFixed(splitControls,"Two contributions → partial contribution");
  assert.equal(await globalAmount("Conjunta","Alex",true).inputValue(),"20,00");
  assert.match(await globalCell(jointCard(),"first").innerText(),/Alex no ingresa/);
  assert.match(await globalSummary().innerText(),/Restan\s+20,00/);
  await toggleMethod(jointCard());
  await toggleMethod(jointCard());
  assert.equal(await globalAmount("Conjunta","Alex",true).inputValue(),"20,00");
  await globalAmount("Conjunta","Alex",true).fill("140,00");
  await button("Registrar pagos").click();
  await dialog().getByText("Todo compensado").waitFor();
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  const reimbursement=snapshot.movements.findLast(m=>m.jointMode==="joint-reimbursement");
  assert.equal(reimbursement.jointTotalCents,14000);
  assert.equal(reimbursement.cents,4000);
  assert.equal(snapshot.movements.findLast(m=>m.kind==="transfer"&&m.from==="second"&&m.to==="first").cents,13000);
  await button("Cerrar").click();
  await button("Historial").click();
  await page.locator('[data-movement-id="'+reimbursement.id+'"] .cd-movement-main').click();
  assert.match(await dialog().getByLabel("Ingresos en la conjunta").innerText(),/Total a la conjunta\s+140,00/);
  assert.equal(await dialog().getByLabel("Sam a Conjunta",{exact:true}).count(),1);
  assert.equal(await dialog().getByLabel("Alex a Conjunta",{exact:true}).count(),1);
  assert.equal(await dialog().getByLabel("Conjunta a Alex",{exact:true}).count(),0);
  await checkModal("joint-reimbursement-detail",true);
  await button("Editar").click();
  assert.equal(await totalInput().inputValue(),"140,00");
  assert.equal(await targetInput().inputValue(),"40,00");
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  await button("Pendientes").click();
  await page.getByText("Sin gastos pendientes").waitFor();
  // Individual settlement with the reverse creditor and a partial deposit.
  await addExpense("Otro gasto compartido","40,00","Sam","Conjunta");
  await button("Liquidar Otro gasto compartido").click();
  await selectValue("Forma de pago","joint-reimbursement");
  assert.equal(await totalInput().inputValue(),"40,00");
  assert.match(await planCell("first").innerText(),/40,00/);
  assert.match(await planCell("second").innerText(),/0,00/);
  await totalInput().fill("20,00");
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.deepEqual(balances(snapshot.movements),{first:0,second:2000,joint:-2000});
  await button("Liquidar Otro gasto compartido").click();
  assert.equal(await dialog().getByLabel("Importe (€)").inputValue(),"20,00");
  await selectValue("Forma de pago","joint-reimbursement");
  assert.equal(await totalInput().inputValue(),"20,00");
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  // Mixed recipients: only the personal debt can change to contributions;
  // the existing bank transfer to joint remains independently editable.
  await addExpense("Deuda personal 170","170,00","Alex","Sam");
  await addExpense("Deuda conjunta 50","50,00","Conjunta","Sam");
  await button("Liquidación global").click();
  assert.equal(await globalAmount("Sam","Alex").inputValue(),"170,00");
  assert.equal(await globalAmount("Sam","Conjunta").inputValue(),"50,00");
  await toggleMethod(personalCard());
  assert.equal(await globalAmount("Sam","Alex",true).inputValue(),"340,00");
  assert.equal(await globalAmount("Sam","Conjunta").inputValue(),"50,00");
  assert.equal(await globalCell(personalCard(),"second").getByLabel("Sam a Conjunta",{exact:true}).count(),1);
  await checkModal("global-adjusted-mixed",true);
  // Register only one payment; the other is still there after saving.
  await personalCard().getByRole("checkbox").uncheck();
  await button("Registrar pago").click();
  await dialog().getByRole("region",{name:"Sam debe a Alex",exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelectorAll("dialog[open] .cd-global-payment").length===1);
  assert.deepEqual(balances(snapshot.movements),{first:17000,second:-17000,joint:0});
  await toggleMethod(personalCard());
  await button("Registrar pago").click();
  await dialog().getByText("Todo compensado").waitFor();
  await button("Cerrar").click();
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  // The global switch minimises actual bank transfers without discarding the
  // independently configured payment methods. Decreasing the total leaves debt.
  await addExpense("Personal para simplificar","130,00","Alex","Sam");
  await addExpense("Conjunta para simplificar","40,00","Alex","Conjunta");
  await button("Liquidación global").click();
  const minimumTotal=()=>dialog().getByLabel("Total simplificado a la conjunta (€)",{exact:true});
  const realMoves=()=>dialog().getByLabel("Movimientos reales");
  for(const size of screens){
    await page.setViewportSize(size);
    await waitForCentered();
    await layout();
    const before=await globalDialogGeometry();
    const normalColumn=await globalAmountColumn(personalCard().locator(".cd-global-row-amount"));
    await simplify().click();
    assert.equal(await minimumTotal().inputValue(),"300,00");
    const simpleColumn=await globalAmountColumn(dialog().locator(".cd-global-total-input .cd-global-row-amount"));
    assert.ok(simpleColumn.every((value,i)=>Math.abs(value-normalColumn[i])<1.1),"Simplified mode changed the amount column");
    assert.equal(await realMoves().locator("[data-actual-transfer]").count(),1);
    assert.equal(await realMoves().getByLabel("Sam a Conjunta",{exact:true}).count(),1);
    assert.equal(await realMoves().getByLabel("Alex a Conjunta",{exact:true}).count(),1);
    assert.match(await realMoves().locator("[data-zero=true]").innerText(),/0,00/);
    assert.match(await realMoves().innerText(),/300,00/);
    await layout();
    const after=await globalDialogGeometry();
    assert.ok(after.every((value,i)=>Math.abs(value-before[i])<1.1),"Global simplification moved modal: "+JSON.stringify({before,after}));
    await simplify().click();
    assert.equal(await globalAmount("Sam","Alex").inputValue(),"130,00");
  }
  await page.setViewportSize({width:390,height:844});
  await personalCard().getByRole("checkbox").uncheck();
  await simplify().click();
  await checkModal("global-minimum",true);
  await page.emulateMedia({colorScheme:"dark"});
  await screenshot("global-minimum-dark");
  await page.emulateMedia({colorScheme:"light"});
  await minimumTotal().fill("400,00");
  assert.equal(await realMoves().locator("[data-actual-transfer]").count(),2);
  assert.match(await realMoves().innerText(),/350,00/);
  assert.match(await realMoves().innerText(),/50,00/);
  await checkModal("global-minimum-split",true);
  await minimumTotal().fill("200,00");
  assert.match(await globalSummary().innerText(),/Restan\s+50,00/);
  await simplify().click();
  assert.equal(await personalCard().getByRole("checkbox").isChecked(),false);
  await simplify().click();
  assert.equal(await minimumTotal().inputValue(),"200,00");
  await minimumTotal().fill("300,00");
  await button("Registrar pago").click();
  await dialog().getByText("Todo compensado").waitFor();
  await button("Cerrar").click();
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  // Equal advances count as already contributed. A difference needs just one
  // payment, and equal advances need no bank transfer at all.
  await addExpense("Anticipo A","40,00","Alex","Conjunta");
  await addExpense("Anticipo B","30,00","Sam","Conjunta");
  await button("Liquidación global").click();
  await simplify().click();
  assert.equal(await minimumTotal().inputValue(),"10,00");
  assert.equal(await realMoves().locator("[data-actual-transfer]").count(),1);
  assert.match(await realMoves().innerText(),/10,00/);
  await checkModal("global-minimum-advances",true);
  await button("Registrar pago").click();
  await dialog().getByText("Todo compensado").waitFor();
  await button("Cerrar").click();
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  await addExpense("Anticipos iguales A","20,00","Alex","Conjunta");
  await addExpense("Anticipos iguales B","20,00","Sam","Conjunta");
  await button("Liquidación global").click();
  await simplify().click();
  assert.equal(await minimumTotal().inputValue(),"0,00");
  assert.equal(await realMoves().locator("[data-actual-transfer]").count(),0);
  await checkModal("global-minimum-zero",true);
  await button("Registrar compensación").click();
  await dialog().getByText("Todo compensado").waitFor();
  await button("Cerrar").click();
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  await addExpense("Compra desde conjunta","22,00","Conjunta","Sam");
  await button("Liquidación global").click();
  await button("Registrar devolución").click();
  await dialog().getByLabel("Concepto").fill("Reintegro de compra");
  await dialog().getByLabel("Importe (€)").fill("22,00");
  const repaymentGeometry=await entryGeometry();
  await chooseAccount("¿Desde qué cuenta?","Sam");
  await stable(repaymentGeometry,"Standalone repayment payer");
  await chooseAccount("¿Quién recibió el dinero?","Conjunta");
  await stable(repaymentGeometry,"Standalone repayment destination");
  await checkModal("repayment",true);
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  assert.deepEqual(balances(snapshot.movements),{first:0,second:0,joint:0});
  assert.equal(snapshot.movements.at(-1).to,"joint");
  assert.equal(snapshot.movements.at(-1).creditedTo,undefined);
  await button("Ver Reintegro de compra").waitFor();
  await button("Pendientes").click();
  await page.getByText("Sin gastos pendientes").waitFor();
  // Long names and amounts must not create horizontal scroll in forms.
  await button("Ver balance de cuentas").click();
  await button("Configurar nombres").click();
  await dialog().getByLabel("Persona 1").fill("Alejandro de la Fuente");
  await dialog().getByLabel("Persona 2").fill("Samantha Fernández");
  await button("Guardar nombres").click();
  await dialog().waitFor({state:"hidden"});
  await page.setViewportSize({width:320,height:568});
  await button("Nuevo gasto").click();
  await dialog().getByLabel("Importe (€)").fill("1000000,00");
  await waitForCentered();
  const longNamesGeometry=await entryGeometry();
  await chooseAccount("¿Quién pagó?","Alejandro de la Fuente");
  await stable(longNamesGeometry,"Long payer");
  await chooseAccount("¿A quién correspondía?","Samantha Fernández");
  await stable(longNamesGeometry,"Long destination");
  await dialog().getByLabel("Concepto").fill("Compra de importe elevado con nombres largos");
  await layout();
  await button("Guardar gasto").click();
  await dialog().waitFor({state:"hidden"});
  await button("Ver balance de cuentas").click();
  await checkModal("balance-long",true);
  await button("Configurar nombres").click();
  await checkModal("names",true);
  await button("Cerrar").click();
  await button("Liquidación global").click();
  await checkModal("global-long",true);
  await button("Cerrar").click();
  await button("Liquidar Compra de importe elevado con nombres largos").click();
  await checkModal("individual-long",true);
  for(const size of screens) {
    await page.setViewportSize(size);
    await waitForCentered();
    const direct=await entryGeometry();
    await selectValue("Forma de pago","joint-contributions");
    await totalInput().fill("1999999,98");
    await targetInput().fill("0,01");
    await stable(direct,"Long names and deposits");
    await selectValue("Forma de pago","direct");
    await stable(direct,"Back to direct with long names");
  }
  await button("Cerrar").click();
  await button("Ver Compra de importe elevado con nombres largos").click();
  await checkModal("detail-long",true);
  await button("Editar").click();
  await checkModal("edit-expense",true);
  await button("Cerrar").click();
  await button("Liquidar Compra de importe elevado con nombres largos").click();
  await selectValue("Forma de pago","joint-contributions");
  await totalInput().fill("1999999,98");
  await targetInput().fill("0,01");
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  await button("Historial").click();
  await button("Ver Liquidación: Compra de importe elevado con nombres largos").click();
  await checkModal("joint-detail-long",true);
  assert.equal(await dialog().locator(".cd-contribution-person .cd-route").count(),2);
  await button("Cerrar").click();
  // Reciprocal expenses can still be closed without a transfer.
  snapshot={...empty(),names:{first:"Alex",second:"Sam"},revision:randomUUID()};
  await page.reload();
  await button("Nuevo gasto").waitFor();
  await addExpense("Compensación A","10,00","Alex","Sam");
  await addExpense("Compensación B","10,00","Sam","Alex");
  await button("Liquidación global").click();
  await dialog().getByText("Sin transferencias necesarias").waitFor();
  await checkModal("offset",true);
  await button("Compensar pendientes").click();
  await dialog().getByText("Todo compensado").waitFor();
  await button("Cerrar").click();
  await button("Historial").click();
  await button("Ver Compensación de gastos").click();
  await checkModal("offset-detail",true);
  await button("Cerrar").click();
  // Restore short names for the dense synthetic fixture.
  await page.setViewportSize({width:390,height:844});
  snapshot={...snapshot,names:{first:"Alex",second:"Sam"}};
  // Scale check: more than two pages, varied directions, names and dates, and a
  // matching item outside the first page. All entries use disposable fixture data.
  const concepts = ["Supermercado","Gasolina","Farmacia","Panadería","Restaurante","Regalo","Parking","Material infantil","Café","Compra hogar"];
  const date = today();
  const synthetic = Array.from({length:135}, (_, i) => {
    const pair = [["first","joint"],["second","first"],["joint","second"]][i%3];
    return {id:randomUUID(),kind:"expense",concept:i===0?"Óptica antigua":concepts[i%concepts.length]+" "+(i+1),
      date:new Date(Date.parse(date+"T12:00:00Z")-Math.floor((134-i)/12)*86400000).toISOString().slice(0,10),
      cents:500+i*43,from:pair[0],to:pair[1]};
  });
  snapshot={...empty(),names:snapshot.names,revision:randomUUID(),movements:synthetic};
  await page.reload();
  await button("Ver balance de cuentas").waitFor();
  await page.locator(".cd-movement").first().waitFor();
  assert.equal(await page.locator(".cd-movement").count(),50);
  await page.setViewportSize({width:390,height:844});
  await fits();
  const dense = await page.evaluate(()=>{
    const list=document.querySelector(".cd-history").getBoundingClientRect();
    const header=document.querySelector(".cd-balance-panel").getBoundingClientRect();
    return {listHeight:list.height,headerHeight:header.height,visible:[...document.querySelectorAll(".cd-movement")].filter(e=>{const r=e.getBoundingClientRect();return r.top>=list.top&&r.bottom<=list.bottom}).length};
  });
  assert.ok(dense.headerHeight<65&&dense.listHeight>=650&&dense.visible>=10, JSON.stringify(dense));
  if(process.env.COUPLE_SCREENSHOT)await page.screenshot({path:process.env.COUPLE_SCREENSHOT});
  if(process.env.COUPLE_DARK_SCREENSHOT){await page.emulateMedia({colorScheme:"dark"});await page.screenshot({path:process.env.COUPLE_DARK_SCREENSHOT});await page.emulateMedia({colorScheme:"light"});}
  await page.setViewportSize({width:1440,height:900});await fits();
  if(process.env.COUPLE_DESKTOP_SCREENSHOT)await page.screenshot({path:process.env.COUPLE_DESKTOP_SCREENSHOT});
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:/^Mostrar 50 más/}).click();
  assert.equal(await page.locator(".cd-movement").count(),100);
  await page.getByRole("button",{name:/^Mostrar 35 más/}).click();
  assert.equal(await page.locator(".cd-movement").count(),135);
  // Search and account filter operate on every movement, not the current page.
  await button("Buscar y filtrar").click();
  await page.getByLabel("Buscar movimientos").fill("optica antigua");
  await button("Ver Óptica antigua").waitFor();
  assert.equal(await page.locator(".cd-movement").count(),1);
  await page.getByLabel("Filtrar por cuenta").selectOption("second");
  await page.getByText("No hay coincidencias").waitFor();
  await page.getByLabel("Filtrar por cuenta").selectOption("joint");
  await button("Ver Óptica antigua").waitFor();
  await button("Liquidar Óptica antigua").click();
  assert.equal(await dialog().getByLabel("Importe (€)").inputValue(),"5,00");
  await button("Guardar pago").click();
  await dialog().waitFor({state:"hidden"});
  await page.getByText("No hay coincidencias").waitFor();
  await button("Historial").click();
  await button("Ver Óptica antigua").waitFor();
  assert.equal(await page.locator(".cd-movement").count(),2);
  await button("Cerrar búsqueda y limpiar filtros").click();
  assert.equal(await page.locator(".cd-movement").count(),50);
  if(process.env.COUPLE_HISTORY_SCREENSHOT)await page.screenshot({path:process.env.COUPLE_HISTORY_SCREENSHOT});
  await button("Ver balance de cuentas").click();
  await dialog().getByRole("heading",{name:"Balance de cuentas"}).waitFor();
  await dialog().getByText("Conjunta",{exact:true}).waitFor();
  await checkModal("balance",true);
  await button("Cerrar").click();
  // Representative names and amounts from the intended couple workflow,
  // using only synthetic expenses. Capture the full ledger in both modes.
  snapshot={...empty(),names:{first:"Daniel",second:"Cristina"},revision:randomUUID(),
    movements:[{id:randomUUID(),kind:"expense",concept:"Compra personal",date:today(),cents:13000,from:"first",to:"second"},
      {id:randomUUID(),kind:"expense",concept:"Compra compartida",date:today(),cents:4000,from:"first",to:"joint"}]};
  await page.reload();
  await button("Nuevo gasto").waitFor();
  await button("Liquidación global").click();
  await checkModal("global-daniel-cristina",true);
  await toggleMethod(globalCard("Conjunta","Daniel"));
  await checkModal("global-daniel-cristina-adjusted",true);
  for(const size of [{width:320,height:568},{width:390,height:844}]){
    await page.setViewportSize(size);
    await layout();
    const truncated=await dialog().locator(".cd-global-route-row .cd-route-party > span:last-child").evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>({name:el.textContent,width:el.clientWidth,needed:el.scrollWidth})));
    assert.deepEqual(truncated,[],"Typical participant names must remain fully readable at "+size.width+"px");
  }
  await simplify().click();
  await checkModal("global-daniel-cristina-minimum",true);
  for(const size of [{width:320,height:568},{width:390,height:844}]){
    await page.setViewportSize(size);
    await layout();
    const truncated=await dialog().locator(".cd-global-actual-row .cd-route-party > span:last-child").evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>({name:el.textContent,width:el.clientWidth,needed:el.scrollWidth})));
    assert.deepEqual(truncated,[],"Simplified routes must remain fully readable at "+size.width+"px");
  }
  await button("Cerrar").click();
  await page.goto(origin+"/individual");
  await page.getByText("Un espacio para los dos").waitFor();
  assert.equal(await button("Nuevo gasto").count(),0);
  assert.deepEqual(errors,[]);
  console.log("PayPong: names, shared-only, selected expense, partial/full individual and global settlement, reload, linked deletion, 4 viewport sizes, 135-entry list, pagination, search, account filters and joint-account reimbursement passed.");
} finally {
  await browser.close(); await new Promise(r=>server.close(r)); await rm(out,{recursive:true,force:true});
}
