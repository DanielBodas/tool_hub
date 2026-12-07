import {seed,has,annual,result} from './workbench-model.mjs';

export function mountWorkbench(root, scope) {
const $=id=>root.querySelector('#'+id), modal=$('modal'), form=$('modalForm'), key='toolhub:offer-workbench:v1:'+scope;
let s=seed();s.offers=[];
try{const x=JSON.parse(localStorage.getItem(key));if(x&&[x.offers,x.concepts,x.groups].every(Array.isArray))s=x}catch{}
let page='offers', editing=null, dialogSave=null, nextOpen=null;
const save=()=>{try{localStorage.setItem(key,JSON.stringify(s))}catch{$('storage-status').textContent='Este navegador no permite guardar los cambios. Se perderán al cerrar.'}};
const fmt=(x,max=1)=>x==null?'—':new Intl.NumberFormat('es-ES',{maximumFractionDigits:max}).format(x);
const esc=(x)=>String(x??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const types={number:'Solo dato medible',personal:'Solo opinión',mixed:'Dato medible + opinión',commute:'Desplazamiento en coche'};
const field=(label,name,val,attrs='')=>'<label class="field">'+esc(label)+'<input name="'+name+'" value="'+esc(val)+'" '+attrs+'></label>';
const num=(label,name,val,attrs='')=>field(label,name,val,'type="number" step="any" inputmode="decimal" '+attrs);
const opt=(choices,value)=>choices.map(([k,label])=>'<option value="'+esc(k)+'" '+(String(k)===String(value)?'selected':'')+'>'+esc(label)+'</option>').join('');
const select=(label,name,choices,v)=>'<label class="field">'+esc(label)+'<select name="'+name+'">'+opt(choices,v)+'</select></label>';
const btn=(label,action,id,cls='')=>'<button type="button" class="'+cls+'" data-action="'+action+'"'+(id!=null?' data-id="'+id+'"':'')+'>'+esc(label)+'</button>';
const chip=(label,cls='')=>'<span class="chip '+cls+'">'+esc(label)+'</span>';
const header=(title,desc,buttons='')=>'<div class="topline"><div><h2>'+esc(title)+'</h2><p class="muted small">'+esc(desc)+'</p></div><div class="actions">'+buttons+'</div></div>';
const info=c=>c.kind==='commute'?'Coste anual + tu nota':c.kind==='personal'?'Tu nota /10':c.kind==='mixed'?(c.unit||'Dato medible')+' + tu nota':c.unit||'Dato medible';
function openDialog(title,body,saveFn){
 form.innerHTML='<div class="topline"><h2 id="modalHeading">'+esc(title)+'</h2></div>'+body+'<p class="error small" id="formError" role="alert"></p><div class="actions"><button type="submit" class="primary">Guardar</button>'+btn('Cancelar','close')+'</div>';
 dialogSave=saveFn;modal.showModal();form.querySelector('input,select')?.focus();
}
function render(){
 root.querySelectorAll('[data-tab]').forEach(t=>{if(t.dataset.tab===page)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current')});
 $('page').innerHTML=page==='settings'?settings():page==='compare'?compare():editing?offerForm(s.offers.find(o=>o.id===editing)):offers();
 if(page==='settings'&&nextOpen!==null){const d=root.querySelector('[data-group-section="'+nextOpen+'"]');if(d)d.open=true;nextOpen=null}
}
function switchPage(p){page=p;editing=null;render()}
function offers(){
 return header('Mis ofertas','Crea un puesto y rellena su ficha con los conceptos de tu plantilla.',btn('+ Nueva oferta','new-offer',null,'primary')+(!s.offers.length?btn('Cargar ejemplo','demo'):''))+
 (s.offers.length?'<div class="grid">'+s.offers.map(o=>{const r=result(s,o);return '<article class="card"><h3>'+esc(o.name)+'</h3>'+chip(r.missing?r.missing+' por completar':r.score==null?'Sin criterios activos':'Ficha completa',r.missing?'pending':'status')+'<div class="actions smallfoot">'+btn('Abrir ficha','edit-offer',o.id)+ '</div></article>'}).join('')+'</div>':'<div class="card muted">Todavía no hay puestos guardados.</div>');
}
function offerForm(o){
 return header(o.name,'Rellena solo los datos que conozcas. Guardamos los cambios al escribir.',btn('Volver a mis ofertas','back')+btn('Ver comparativa','to-compare',null,'primary'))+
 '<div class="card"><div class="topline"><h3>Datos de la oferta</h3>'+btn('Eliminar oferta','delete-offer',o.id,'link danger')+'</div><div class="fields">'+field('Nombre del puesto o empresa','offerName',o.name,'maxlength="65"')+'</div></div>'+
 s.groups.map(g=>{const list=s.concepts.filter(c=>c.g===g.id);return !list.length?'':'<section class="card"><h3>'+esc(g.name)+'</h3>'+list.map(c=>offerRow(c,o.v[c.id]||{})).join('')+'</section>'}).join('')+
 (!s.concepts.length?'<p class="card">Añade conceptos desde Configuración para empezar tu ficha.</p>':'');
}
function offerRow(c,v){
 const tag=(k)=>'data-c="'+c.id+'" data-value="'+k+'" min="0"';
 const content=c.kind==='commute'?
 num('Km por trayecto','km',v.km,tag('km'))+num('Minutos por trayecto','min',v.min,tag('min'))+num('Días de oficina al año','days',v.days,tag('days')+' max="366"'):
 c.kind==='personal'?'':num(c.unit?'Dato ('+c.unit+')':'Dato medible','n',v.n,'data-c="'+c.id+'" data-value="n"');
 return '<div class="rule"><strong>'+esc(c.name)+'</strong>'+(c.optional?' '+chip('Opcional'):'')+'<div class="fields">'+content+
 (c.kind==='number'?'':num('Cómo te encaja (0–10)','p',v.p,tag('p')+' max="10"'))+
 '</div>'+(c.kind==='commute'?'<p class="muted small" data-derived="'+c.id+'">'+esc(derived(c,v))+'</p>':'')+'</div>';
}
function derived(c,v){const amt=annual(c,v);const h=has(v.min)&&has(v.days)?v.min*2*v.days/60:null;return (amt===null?'Calcula el coste con los km y días de oficina.':'Coste estimado: '+fmt(amt,0)+' €/año')+(h===null?'':' · '+fmt(h,0)+' h/año en carretera')}
function settings(){
 return header('Tu plantilla','Configúrala una vez. Los cambios se aplican a todas las ofertas.',btn('+ Grupo','new-group',null,'primary'))+
 s.groups.map((g,i)=>{const cs=s.concepts.filter(c=>c.g===g.id);return '<details class="card groupdetails" data-group-section="'+g.id+'" '+(i===0?'open':'')+'><summary>'+esc(g.name)+' <span class="muted small">· '+cs.length+' '+(cs.length===1?'concepto':'conceptos')+'</span></summary>'+
 cs.map(c=>'<div class="rule topline"><div><strong>'+esc(c.name)+'</strong><div class="muted small">'+esc(info(c))+(c.optional?' · Opcional':'')+'</div></div>'+btn('Editar '+c.name,'edit-concept',c.id)+'</div>').join('')+
 '<div class="actions subline">'+btn('+ Concepto','new-concept',g.id,'primary')+btn('Editar grupo','edit-group',g.id,'link')+'</div></details>'}).join('')+
 (!s.groups.length?'<div class="card muted">Crea un grupo, como Bienestar, y añade su primer concepto.</div>':'');
}
function compare(){
 const res=s.offers.map(o=>[o,result(s,o)]);
 const ready=res.filter(([,r])=>r.score!=null&&!r.missing).sort((a,b)=>b[1].score-a[1].score);
 const label=res.length>1&&ready.length===res.length?Math.round(ready[0][1].score*10)===Math.round(ready[1][1].score*10)?'Empate en la nota final.':ready[0][0].name+' obtiene la nota más alta.':res.length>1&&ready.length<res.length?'Hay fichas incompletas o sin criterios activos. No se asigna un ganador.':'Todas las ofertas se evalúan con la misma plantilla.';
 return header('Comparar',label,btn('+ Nueva oferta','new-offer',null,'primary'))+
 '<div class="scores">'+res.map(([o,r])=>'<article class="card"><h3>'+esc(o.name)+'</h3><span class="score amount">'+fmt(r.score)+'</span> <small>/ 100</small><div class="meter" aria-hidden="true"><span style="width:'+(r.score??0)+'%"></span></div>'+
 (r.missing?chip('Provisional · '+r.missing+' pendientes','pending'):'')+(r.optional?chip(r.optional+' opcionales sin puntuar'):'')+r.gs.filter(g=>g.active).map(g=>'<div class="subscore small"><span>'+esc(g.name)+'</span><strong>'+fmt(g.score)+'</strong></div>').join('')+
 btn('Editar ficha','edit-offer',o.id,'link')+'</article>').join('')+'</div>'+
 (res.length&&s.concepts.length?'<details class="card" open><summary>Datos lado a lado</summary><div class="comparebox"><table><thead><tr><th>Concepto</th>'+res.map(([o])=>'<th>'+esc(o.name)+'</th>').join('')+'</tr></thead><tbody>'+
 s.groups.flatMap(g=>s.concepts.filter(c=>c.g===g.id)).map(c=>'<tr><th scope="row">'+esc(c.name)+'</th>'+res.map(([o])=>'<td>'+esc(show(c,o.v[c.id]||{}))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>':'');
}
function show(c,v){
 const a=c.kind==='commute'?annual(c,v):v.n, b=v.p;
 const aText=c.kind==='personal'||!has(a)?'':fmt(a)+(c.kind==='commute'?' €/año':c.unit?' '+c.unit:'');
 const bText=c.kind==='number'||!has(b)?'':fmt(b)+'/10';
 const trip=c.kind==='commute'?[has(v.km)?fmt(v.km)+' km':null,has(v.min)?fmt(v.min)+' min':null].filter(Boolean).join(' / '):'';
 return [trip?trip+' por trayecto':'',aText,bText].filter(Boolean).join(' · ')||'Sin dato';
}
function groupDialog(id){
 const g=s.groups.find(o=>o.id===id);
 openDialog(g?'Editar grupo':'Nuevo grupo',field('Nombre','name',g?.name,'required maxlength="45" placeholder="Ej. Salud"')+
 '<details><summary>Peso del grupo</summary>'+num('Peso (1 = normal, 0 = no puntúa)','weight',g?.weight??1,'min="0" max="10" required')+'</details>'+
 (g?btn('Eliminar grupo','delete-group',g.id,'link danger'):''),
 d=>{const name=d.get('name').trim();if(!name)return 'Escribe un nombre.';
 const n={id:g?.id??s.next++,name,weight:Number(d.get('weight'))};if(g)Object.assign(g,n);else s.groups.push(n);nextOpen=n.id;});
}
function conceptDialog(id,gid){
 const c=s.concepts.find(x=>x.id===id),v=c||{g:gid??s.groups[0]?.id,name:'',kind:'personal',unit:'',low:0,high:10,personal:50,rate:.25,weight:1};
 openDialog(c?'Editar concepto':'Nuevo concepto',
 field('Nombre','name',v.name,'required maxlength="55" placeholder="Ej. Teletrabajo"')+
 '<div class="fields">'+select('Grupo','group',s.groups.map(g=>[g.id,g.name]),v.g)+select('¿Qué quieres evaluar?','kind',Object.entries(types),v.kind)+'</div>'+
 '<div id="unitArea">'+field('Unidad del dato','unit',v.unit,'maxlength="18" placeholder="Ej. días al año"')+'</div>'+
 '<label class="field toggle"><input type="checkbox" name="optional" '+(v.optional?'checked':'')+'> Concepto opcional</label><p class="muted small">Si se deja vacío, no puntúa ni bloquea la comparación.</p>'+
 '<details><summary>Cómo puntúa · escala y peso</summary><p class="muted small">El peso vale para todas las ofertas. Si medir menos es mejor, pon el valor más bajo en «10 puntos».</p>'+
 num('Peso (1 = normal, 0 = no puntúa)','weight',v.weight,'min="0" max="10" required')+
 '<div class="fields" id="rangeArea">'+num('Valor que da 0 puntos','low',v.low)+num('Valor que da 10 puntos','high',v.high)+'</div>'+
 '<div id="mixArea">'+num('Peso de tu opinión (%)','personal',v.personal,'min="0" max="100"')+'</div>'+
 '<div id="rateArea">'+num('Coste estimado por km (€)','rate',v.rate??.25,'min="0" max="100"')+'</div></details>'+
 (c?btn('Eliminar concepto','delete-concept',c.id,'link danger'):''),
 d=>{const name=d.get('name').trim(), kind=d.get('kind'), low=Number(d.get('low')),high=Number(d.get('high'));
 if(!name)return 'Escribe un nombre.';if(kind!=='personal'&&(!d.get('low')||!d.get('high')||low===high))return 'Introduce dos valores distintos en la escala.';
 const n={id:c?.id??s.next++,g:Number(d.get('group')),name,kind,optional:d.get('optional')==='on',unit:kind==='commute'?'€/año':d.get('unit').trim(),low,high,weight:Number(d.get('weight')),personal:Number(d.get('personal')),rate:Number(d.get('rate'))};
 if(c)Object.assign(c,n);else s.concepts.push(n);nextOpen=n.g;});
 const ctrl=form.elements.kind, apply=(changed=false)=>{
 const k=ctrl.value, regular=k==='number'||k==='mixed';
 $('unitArea').hidden=!regular;$('rangeArea').hidden=k==='personal';$('mixArea').hidden=k!=='mixed'&&k!=='commute';$('rateArea').hidden=k!=='commute';
 form.elements.personal.disabled=k!=='mixed'&&k!=='commute';form.elements.rate.required=k==='commute';form.elements.rate.disabled=k!=='commute';
 if(changed&&k==='commute'){form.elements.low.value=3000;form.elements.high.value=0;form.elements.rate.value=.25}
 else if(changed){form.elements.low.value=0;form.elements.high.value=10}
 };
 ctrl.addEventListener('change',()=>apply(true));apply();
}
function newOffer(){
 openDialog('Nueva oferta',field('Nombre del puesto o empresa','newName','','required maxlength="65" placeholder="Ej. Product Owner · Empresa X"'),
 d=>{const name=d.get('newName').trim();if(!name)return 'Escribe un nombre.';const o={id:s.next++,name,v:{}};s.offers.push(o);page='offers';editing=o.id;});
}
const controller=new AbortController(), options={signal:controller.signal};
form.addEventListener('submit',e=>{e.preventDefault();const err=dialogSave(new FormData(form));if(err){$('formError').textContent=err;form.querySelector('details')?.setAttribute('open','');return}modal.close();save();render()},options);
root.addEventListener('input',e=>{
 const t=e.target;if(page!=='offers'||!editing||!t.closest('#page'))return;
 const o=s.offers.find(o=>o.id===editing);if(t.name==='offerName'){if(t.value.trim())o.name=t.value.trim();$('page').querySelector('h2').textContent=o.name;save();return}
 if(!t.dataset.c)return;const cid=Number(t.dataset.c), c=s.concepts.find(c=>c.id===cid);const v=o.v[cid]??={};
 v[t.dataset.value]=t.value!==''&&t.validity.valid?Number(t.value):null;
 if(c.kind==='commute')root.querySelector('[data-derived="'+cid+'"]').textContent=derived(c,v);
 save();
},options);
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tab){switchPage(b.dataset.tab);return}
 const {action}=b.dataset,id=Number(b.dataset.id);
 switch(action){
 case 'new-offer':newOffer();return;
 case 'demo':{const samples=seed();if(s.offers.length)return;
 const unchanged=s.concepts.length===samples.concepts.length&&samples.concepts.every(c=>s.concepts.some(x=>x.id===c.id&&x.name===c.name&&x.kind===c.kind&&x.unit===c.unit));
 if(!unchanged){openDialog('Ejemplo no disponible','<p>Tu plantilla ya no coincide con la de ejemplo. Añade una oferta y rellénala con tus conceptos.</p>',()=>null);return;}
 s.offers=samples.offers.map(o=>({...o,id:s.next++}));break;}

 case 'edit-offer':page='offers';editing=id;render();return;
 case 'back':switchPage('offers');return;
 case 'to-compare':switchPage('compare');return;
 case 'new-group':groupDialog();return;
 case 'edit-group':groupDialog(id);return;
 case 'new-concept':conceptDialog(null,id);return;
 case 'edit-concept':conceptDialog(id);return;
 case 'close':modal.close();return;
 case 'delete-offer':if(!confirm('¿Eliminar esta oferta de la maqueta?'))return;s.offers=s.offers.filter(o=>o.id!==id);editing=null;break;
 case 'delete-concept':if(!confirm('¿Eliminar el concepto y sus datos de las fichas?'))return;nextOpen=s.concepts.find(x=>x.id===id)?.g;s.concepts=s.concepts.filter(c=>c.id!==id);s.offers.forEach(o=>delete o.v[id]);modal.close();break;
 case 'delete-group':if(!confirm('¿Eliminar este grupo y todos sus conceptos?'))return;for(const c of s.concepts.filter(c=>c.g===id))s.offers.forEach(o=>delete o.v[c.id]);s.groups=s.groups.filter(g=>g.id!==id);s.concepts=s.concepts.filter(c=>c.g!==id);modal.close();break;
 default:return;
 }
 save();render();
},options);render();
return ()=>{controller.abort();if(modal.open)modal.close()};
}
