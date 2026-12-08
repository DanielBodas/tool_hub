import assert from 'node:assert/strict';
import {chromium,webkit,devices,request} from '@playwright/test';
// Run against a local build with an empty disposable workspace, never against deployed data.
const pinCode=process.env.JOB_OFFER_EVALUATOR_TEST_PIN;
assert.ok(pinCode,"Set JOB_OFFER_EVALUATOR_TEST_PIN to the PIN of the disposable test server");
const origin='http://127.0.0.1:4300',url='/tools/job-offer-evaluator',api='/api/job-offer-evaluator';
const safari=process.env.JOB_OFFER_EVALUATOR_TEST_BROWSER==="webkit";
const desktop=process.env.JOB_OFFER_EVALUATOR_TEST_VIEWPORT==="desktop";
const browser=await (safari?webkit:chromium).launch({
  executablePath:safari?undefined:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true
});
const context=await browser.newContext({
  ...(safari?devices["iPhone 14"]:{}),baseURL:origin,viewport:desktop?{width:1280,height:800}:safari?{width:390,height:844}:{width:320,height:680},isMobile:!desktop,hasTouch:!desktop,deviceScaleFactor:1
});
context.setDefaultTimeout(7500);
try{
 const anon=await request.newContext({baseURL:origin});
 assert.equal((await anon.get(api)).status(),401);
 const pin=await anon.post('/api/auth/unlock',{data:{pin:pinCode,type:'tool',toolId:'job-offer-evaluator'}});
 assert.equal(pin.status(),200);
 const [name,value]=pin.headersArray().find(h=>h.name.toLowerCase()==='set-cookie').value.split(';')[0].split('=');
 await context.addCookies([{name,value,url:origin,httpOnly:true,secure:false,sameSite:'Lax'}]);
 const initial=await context.request.get(api);
 assert.equal(initial.status(),200);
 const workspace=await initial.json();
 assert.equal(workspace.revision,null,'Use a new database for this run');
 assert.equal(workspace.offers.length,0,'Refusing to edit a database with existing offers');
 const p=await context.newPage();const errors=[];p.on('pageerror',err=>errors.push(err.message));
 const nav=(name,page=p)=>page.getByRole('navigation',{name:'Comparador'}).getByRole('button',{name,exact:true});
 const overflow=page=>page.evaluate(()=>({width:innerWidth,doc:document.documentElement.scrollWidth,dialog:[...document.querySelectorAll('dialog[open]')].map(e=>[e.clientWidth,e.scrollWidth])}));
 const checkOverflow=async()=>{const v=await overflow(p);assert.ok(v.doc<=v.width&&v.dialog.every(([w,s])=>w>=s),JSON.stringify(v));};
 // The frame, header, and actions must not move when only the content changes.
 let frameSize;
 const frame=async dialog=>{
   await dialog.waitFor();
   const rect=await dialog.boundingBox();
   const head=await dialog.locator('header').boundingBox();
   const foot=await dialog.locator('footer').boundingBox();
   assert.ok(rect.height>200 && rect.width<=p.viewportSize().width);
   assert.ok(rect.y>=0&&rect.y+rect.height<=p.viewportSize().height+1);
   if(desktop){
     assert.ok(rect.x>0&&rect.y>0,'Desktop dialog is centered with space around it');
   }else{
     const viewport=await p.evaluate(()=>({top:visualViewport.offsetTop,height:visualViewport.height,width:visualViewport.width}));
     assert.ok(Math.abs(rect.y-viewport.top)<1.5&&Math.abs(rect.height-viewport.height)<1.5&&Math.abs(rect.width-viewport.width)<1.5,'Phone dialogs cover the visible page edge to edge');
     assert.ok(await dialog.evaluate(el=>el.contains(document.elementFromPoint(2,2))),'The dialog, not the dimmed app behind it, occupies the top edge');
   }
   const size=[rect.width,rect.height,head.height,foot.height].map(Math.round);
   frameSize??=size;
   assert.deepEqual(size,frameSize,'Every editor has the same frame and controls');
   return [rect.x,rect.y,head.y,foot.y].map(Math.round);
 };
 const post=(page=p)=>page.waitForResponse(r=>r.url().endsWith(api)&&r.request().method()==='POST');
 await p.route('**'+api,route=>route.fulfill({status:503,json:{error:'Unavailable'}}));
 await p.goto(url);await p.getByRole('heading',{name:'No se pudieron cargar tus ofertas'}).waitFor();
 assert.equal(await p.getByRole('button',{name:'Nueva oferta',exact:true}).count(),0);
 await p.unroute('**'+api);await p.getByRole('button',{name:'Reintentar carga'}).click();
 await p.getByText('Todavía no hay ofertas.',{exact:false}).waitFor();await checkOverflow();
 await nav('Comparar').click();await p.getByText('Añade tu puesto actual y otra oferta para compararlos.').waitFor();
 const title='Especialista '+('X'.repeat(65));
 const create=async (name,company)=>{
   await nav('Mis ofertas').click();
   await p.getByRole('region',{name:'Mis ofertas'}).getByRole('button',{name:'Nueva oferta',exact:true}).click();
   const form=p.getByRole('dialog',{name:'Nueva oferta'});
   const initialFrame=await frame(form);
   await form.getByRole('button',{name:'Guardar oferta'}).click();await form.getByRole('alert').getByText('Introduce el título y la empresa.').waitFor();
   assert.equal(await form.getByRole('textbox',{name:'Título del puesto'}).evaluate(el=>el===document.activeElement),true);
   await form.getByRole('textbox',{name:'Título del puesto'}).fill(name);
   await form.getByRole('textbox',{name:'Empresa'}).fill(company);
   await form.getByRole('button',{name:'Evaluación',exact:true}).click();
   await form.getByRole('heading',{name:'Datos y valoraciones'}).waitFor();
   if(company==='Empresa Sur'){
     await form.locator('summary').filter({hasText:'Flexibilidad y Conciliación'}).click();
     assert.deepEqual(await frame(form),initialFrame);
     const days=form.getByRole('spinbutton',{name:'Días de Vacaciones / Año',exact:true});
     await days.fill('24');
     await form.getByRole('button',{name:'Aumentar Días de Vacaciones / Año',exact:true}).click();
     assert.equal(await days.inputValue(),'25');
     await form.locator('summary').filter({hasText:'Beneficios y Salud'}).click();
     assert.deepEqual(await frame(form),initialFrame);
     const benefit=form.getByRole('group',{name:'Seguro Médico Privado'});
     const no=benefit.getByRole('button',{name:'No',exact:true});
     await no.click();assert.equal(await no.getAttribute('aria-pressed'),'true');
     const none=benefit.getByRole('button',{name:'Sin dato',exact:true});
     await none.click();assert.equal(await none.getAttribute('aria-pressed'),'true');
     await benefit.getByRole('button',{name:'Sí',exact:true}).click();
     await form.locator('summary').filter({hasText:'Notas de la oferta'}).click();
     await form.getByRole('textbox',{name:'Notas de la oferta'}).fill('Nota de prueba para verificar el desplazamiento interior. '.repeat(85));
     await checkOverflow();
   }
   assert.equal(await form.getByRole('textbox',{name:'Título del puesto'}).isVisible(),false);
   await form.getByRole('button',{name:'Puesto',exact:true}).click();
   assert.equal(await form.getByRole('textbox',{name:'Título del puesto'}).inputValue(),name);
   const request=post();await form.getByRole('button',{name:'Guardar oferta'}).click();assert.equal((await request).status(),200);
   await form.waitFor({state:'hidden'});await p.getByRole('status').getByText('Guardado',{exact:true}).waitFor({state:'attached'});
 };
 await create(title,'Empresa Norte');
 await create('Oferta Sur','Empresa Sur');
 const savedValues=(await (await context.request.get(api)).json()).offers.find(offer=>offer.title==='Oferta Sur').values;
 assert.equal(savedValues.c_vacation,25);assert.equal(savedValues.c_health,true);
 await nav('Comparar').click();await p.getByRole('region',{name:'Puestos comparados'}).getByText('Oferta Sur',{exact:true}).waitFor();await checkOverflow();
 assert.doesNotMatch(await p.locator('meta[name=viewport]').getAttribute('content'), /user-scalable=no|maximum-scale=1/);
 const comparable=p.getByRole('region',{name:'Resumen de la comparativa'});
 await comparable.getByRole('button',{name:'Ver también jornada y costes'}).click();
 await comparable.getByText('Valor económico estimado',{exact:false}).first().scrollIntoViewIfNeeded();
 const anchored=p.getByRole('navigation',{name:'Vistas de la comparativa'});
 const picker=desktop?p.getByRole('button',{name:'Cambiar Oferta Sur, Empresa Sur'}):anchored.getByRole('button',{name:/Elegir otro puesto en lugar de Oferta Sur/});
 if(!desktop)await picker.waitFor();
 const strip=await anchored.boundingBox(), masthead=await p.locator('header').first().boundingBox();
 assert.ok(strip.y>=masthead.y+masthead.height-2,'Sticky comparison must not overlap the app header');
 await checkOverflow();
 await picker.click();
 let popup=p.getByRole('dialog',{name:'Cambiar puesto'});await frame(popup);
 await popup.getByRole('button',{name:'Cancelar',exact:true}).click();
 await p.getByRole('button',{name:'Puntuación',exact:true}).click();await p.getByText('Puntos por grupo').waitFor();
 await p.getByRole('button',{name:/Ver detalle de /}).first().click();
 popup=p.getByRole('dialog');await frame(popup);
 await popup.getByRole('button',{name:'Volver a puntuación'}).click();
 await nav('Configuración').click();
 await p.getByRole('button',{name:/^Combustible/}).click();
 popup=p.getByRole('dialog',{name:'Combustible del coche'});await frame(popup);
 await popup.getByRole('button',{name:'Cancelar',exact:true}).click();
 await p.getByRole('button',{name:'Grupo',exact:false}).filter({hasText:'+ Grupo'}).click();
 let response=post();let editor=p.getByRole('dialog',{name:'Nuevo grupo'});await frame(editor);
 await editor.getByRole('textbox',{name:'Nombre del grupo'}).fill('Valores');
 await editor.getByRole('button',{name:'Guardar grupo'}).click();assert.equal((await response).status(),200);
 await p.getByRole('button',{name:/^Valores/}).click();
 await p.getByRole('button',{name:'+ Concepto'}).click();editor=p.getByRole('dialog',{name:'Nuevo concepto'});
 await editor.getByRole('textbox',{name:'Nombre del concepto'}).fill('Impacto '+('Z'.repeat(70)));
 await editor.getByRole('button',{name:'Continuar a puntuación'}).click();
 editor=p.getByRole('dialog',{name:'Puntuación del nuevo concepto'});
 await editor.getByText('Extra opcional',{exact:true}).click();
 await checkOverflow();
 response=post();await editor.getByRole('button',{name:'Guardar concepto'}).click();assert.equal((await response).status(),200);
 let data=await (await context.request.get(api)).json();assert.ok(data.concepts.some(c=>c.name.startsWith('Impacto')&&c.optional));assert.equal(data.offers.length,2);
 await p.getByRole('button',{name:/Editar datos de Impacto/}).click();
 editor=p.getByRole('dialog',{name:'Editar concepto'});
 const conceptFrame=await frame(editor);
 await editor.getByText('Descripción',{exact:true}).click();
 await editor.getByRole('textbox',{name:'Descripción del concepto'}).waitFor();
 assert.deepEqual(await frame(editor),conceptFrame);
 await editor.getByRole('button',{name:'Puntuación',exact:true}).click();
 editor=p.getByRole('dialog',{name:'Editar puntuación'});
 assert.deepEqual(await frame(editor),conceptFrame);
 await editor.getByRole('button',{name:'Concepto',exact:true}).click();
 editor=p.getByRole('dialog',{name:'Editar concepto'});
 assert.ok((await editor.getByRole('textbox',{name:'Nombre del concepto'}).inputValue()).startsWith('Impacto'));
 await editor.getByRole('button',{name:'Cancelar',exact:true}).click();

 const ghost=await context.request.post(api,{data:{...data,type:'full_sync',offers:data.offers.map(o=>({...o,values:{notANumber:"unknown"}}))}});assert.equal(ghost.status(),400);
 const p2=await context.newPage();p2.on('pageerror',e=>errors.push(e.message));await p2.goto(url);await nav('Mis ofertas',p2).waitFor();
 await nav('Mis ofertas').click();
 const edit=async(page,offer,next)=>{
   const card=page.getByRole('article').filter({has:page.getByRole('heading',{name:offer,exact:true})});
   await card.getByRole('button',{name:'Editar'}).click();
   const form=page.getByRole('dialog',{name:'Editar oferta'});
   await form.getByRole('textbox',{name:'Título del puesto'}).fill(next);
   const response=post(page);await form.getByRole('button',{name:'Guardar oferta'}).click();return (await response).status();
 };
 assert.equal(await edit(p,'Oferta Sur','Guardado primero'),200);
 assert.equal(await edit(p2,'Oferta Sur','Mi borrador posterior'),409);
 await p2.getByText(/Otra pestaña guardó antes/).waitFor();
 assert.equal(await p2.getByRole('button',{name:'Editar',exact:true}).first().isDisabled(),true);
 const download=p2.waitForEvent('download');await p2.getByRole('button',{name:'Descargar borrador'}).click();
 assert.equal((await download).suggestedFilename(),'borrador-ofertas.json');
 p2.once('dialog',d=>d.accept());await p2.getByRole('button',{name:'Recargar desde la nube'}).click();
 await p2.getByRole('heading',{name:'Guardado primero',exact:true}).waitFor();
 await p.route('**'+api,route=>route.request().method()==='POST'?route.fulfill({status:503,json:{}}):route.continue());
 assert.equal(await edit(p,'Guardado primero','Edición sin conexión'),503);
 await p.getByText(/pendiente de sincronizar/).waitFor();
 await p.reload();await p.getByRole('heading',{name:'Edición sin conexión',exact:true}).waitFor();
 await p.unroute('**'+api);response=post();await p.getByRole('button',{name:'Reintentar guardado'}).click();assert.equal((await response).status(),200);
 await p.getByRole('status').getByText('Guardado',{exact:true}).waitFor({state:'attached'});
 data=await (await context.request.get(api)).json();assert.ok(data.offers.some(o=>o.title==='Edición sin conexión'));
 const candidate=p.getByRole('article').filter({has:p.getByRole('heading',{name:'Edición sin conexión',exact:true})});
 await candidate.getByRole('button',{name:'Ver detalle',exact:true}).click();
 const offerDetails=p.getByRole('dialog',{name:'Edición sin conexión'});
 const detailFrame=await frame(offerDetails);
 await offerDetails.getByText('Más información',{exact:true}).click();
 assert.deepEqual(await frame(offerDetails),detailFrame);
 const detailBody=offerDetails.locator('[data-editor-body]');
 assert.ok(await detailBody.evaluate(el=>{
   el.scrollTop=el.scrollHeight;
   return el.scrollTop>0;
 }),'Long content should scroll inside the dialog');
 assert.deepEqual(await frame(offerDetails),detailFrame);
 p.once('dialog',d=>d.dismiss());await offerDetails.getByRole('button',{name:'Eliminar oferta'}).click();assert.equal(await candidate.count(),1);
 p.once('dialog',d=>d.accept());response=post();await offerDetails.getByRole('button',{name:'Eliminar oferta'}).click();assert.equal((await response).status(),200);assert.equal(await candidate.count(),0);

 await p.emulateMedia({colorScheme:'dark'});await nav('Configuración').click();
 await p.getByRole('button',{name:/Pesos de grupos/}).click();const mixer=p.getByRole('dialog',{name:'Pesos de grupos'});
 await frame(mixer);
 await mixer.getByRole('group',{name:'Reparto de pesos en directo'}).waitFor();
 const slider=mixer.getByRole('slider').first();const prior=Number(await slider.inputValue());await slider.press('ArrowRight');assert.equal(Number(await slider.inputValue()),prior+100);
 response=post();await mixer.getByRole('button',{name:'Guardar pesos'}).click();assert.equal((await response).status(),200);
 data=await (await context.request.get(api)).json();const total=data.groups.reduce((n,g)=>n+(g.weight??0),0);assert.ok(Math.abs(total-100)<1e-8);
 assert.deepEqual(errors,[]);
 console.log('PASS: PIN and unauthorized, failed load/retry and empty state, create/edit/delete/persist offers, configuration, phone layout, offline and conflict recovery, invalid numeric data rejection, uniform, stable dialog frames, mixer via keyboard.');
}finally{await browser.close();}
