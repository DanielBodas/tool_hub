"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeftRight, BriefcaseBusiness, ChevronDown, ChevronRight, ChevronUp, Gauge, List, Wallet, CalendarDays, Route, Laptop, type LucideIcon} from "lucide-react";
import {isMonetaryBonus} from "./bonusAmount";
import {Editor, Fold, compactButton, primaryButton} from "./OfferLayout";
import {Meter} from "./VisualControls";
import {DecisionBenefits, DecisionGateDetails, GatePill} from "./DecisionComparisonCards";
import {baseScoreInterval,comparisonFuel,comparisonOneOffs,preventsConclusion} from "./decisionComparison";
import {evaluateDecisionGates,type DecisionGates} from "./decisionGates";
import {ScoreLabel, pointsText} from "./PointsBreakdown";
import {annualFuelCost, conceptSource, objectiveValue,personalOpinion, fuelSummary, calculateConceptMonetaryValue, templateWeights, type FuelSettings} from "./initialData";
import {confirmedOfficeDaysPerWeek,getDecisionMetrics} from "./decisionMetrics";
import type {Concept,ConceptGroup,ConceptGroupResult,EvaluationResult,JobOffer} from "./types";

type Side={offer:JobOffer; result?:EvaluationResult};
type Row={label:string;a:number|null;b:number|null;format:(v:number)=>string;delta?:(v:number)=>string;hint?:string; icon?:LucideIcon};
type View="summary"|"score";
const pill="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary";

const euro=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0});
const money=(n:number)=>euro.format(n);
const withUnit=(unit:string)=>(n:number)=>`${pointsText(n)} ${unit}`;
const signed=(value:number,format:(v:number)=>string)=>(value>0?"+":value<0?"−":"")+format(Math.abs(value));
const complete=(r?:EvaluationResult)=>!!r&&r.finalScore!==null&&r.missingRequired===0;

function ComparisonRows({rows,names}:{rows:Row[];names:[string,string]}){
  return <dl className="divide-y divide-border/70">
    {rows.map(({label,a,b,format,delta,hint,icon:Icon})=>{
      const difference=a!==null&&b!==null?b-a:null;
      const scale=a!==null&&b!==null&&a>=0&&b>=0?Math.max(a,b):0;
      return <div key={label} className="px-3 py-2.5">
        <dt className="flex items-center justify-between gap-2 text-xs font-bold">
          <span className="flex min-w-0 items-center gap-1.5">
            {Icon&&<Icon aria-hidden="true" size={14} className="shrink-0 text-primary"/>}
            <span>{label}{hint&&<span className="ml-1 font-normal text-muted-foreground">{hint}</span>}</span>
          </span>
          {difference!==null&&Math.abs(difference)>1e-8&&delta&&<span className="shrink-0 whitespace-nowrap rounded bg-primary/10 px-1.5 py-0.5 text-[11px] leading-tight text-primary">
            <span className="sr-only">Diferencia de {names[1]} respecto a {names[0]}: </span>{signed(difference,delta)}
          </span>}
        </dt>
        <dd className="mt-1 grid grid-cols-2 gap-3 text-base font-black tabular-nums">
          {[a,b].map((value,i)=><div key={i} className={`min-w-0 break-words ${i?"border-l border-border/70 pl-3":""}`}>
            <span className="sr-only">{names[i]}: </span>
            {value===null?<span className="text-sm font-normal text-muted-foreground"><span aria-hidden="true">—</span><span className="sr-only">Sin dato</span></span>:format(value)}
            {Icon&&scale>0&&<div className="mt-1.5"><Meter value={value} max={scale} tone={i?"bg-primary":"bg-muted-foreground/65"} height="h-1"/></div>}
          </div>)}
        </dd>
      </div>;
    })}
  </dl>;
}

export function OfferComparison({offers,results,groups,concepts,fuel,aId,bId,onA,onB,onSwap,formatValue,onAdd,decisionGates,onEditGates}:{
  offers:JobOffer[];results:EvaluationResult[];groups:ConceptGroup[];concepts:Concept[];fuel:FuelSettings;
  aId:string;bId:string;onA:(id:string)=>void;onB:(id:string)=>void;onSwap:()=>void;
  formatValue:(c:Concept,v:number|boolean|undefined)=>string;onAdd?:()=>void;
  decisionGates?:DecisionGates;onEditGates?:()=>void;
}){
  const [view,setView]=useState<View>("summary");
  const [groupId,setGroupId]=useState("");
  const [showMore,setShowMore]=useState(false);
  const [picker,setPicker]=useState<0|1|null>(null);
  const marker=useRef<HTMLSpanElement>(null);
  const [condensed,setCondensed]=useState(false);
  const hasTwo=offers.length>=2;
  useEffect(()=>{
    if(!hasTwo||!marker.current)return;
    const top=()=>document.querySelector("header")?.getBoundingClientRect().bottom??36;
    const sync=()=>{
      if(marker.current)setCondensed(marker.current.getBoundingClientRect().top<=top()+2&&window.innerWidth<640);
    };
    sync();
    window.addEventListener("scroll",sync,{passive:true});
    window.addEventListener("resize",sync);
    return ()=>{window.removeEventListener("scroll",sync);window.removeEventListener("resize",sync);};
  },[hasTwo]);
  const a=offers.find(o=>o.id===aId)??offers[0];
  const b=offers.find(o=>o.id===bId&&o.id!==a?.id)??offers.find(o=>o.id!==a?.id);
  if(!a||!b)return <section className="space-y-2 rounded-xl border border-border bg-card p-4">
    <h2 className="flex items-center gap-2 font-black"><BriefcaseBusiness aria-hidden="true" size={18}/> Compara dos ofertas</h2>
    <p className="text-sm text-muted-foreground">{a?"Añade otro puesto para ver qué cambia respecto a «"+a.title+"».":"Añade tu puesto actual y otra oferta para compararlos."}</p>
    {onAdd&&<button type="button" className={primaryButton} onClick={onAdd}>+ Oferta</button>}
  </section>;
  const sides:[Side,Side]=[{offer:a,result:results.find(r=>r.offerId===a.id)},{offer:b,result:results.find(r=>r.offerId===b.id)}];
  const [rA,rB]=sides.map(s=>s.result);
  const hasExtras=sides.some(({result})=>!!result?.extraPoints);
  const [dA,dB]=[a,b].map(o=>getDecisionMetrics(o,concepts));
  const [gasA,gasB]=[a,b].map(o=>decisionGates?comparisonFuel(o,fuel):annualFuelCost(o,fuel)??null);
  const gates=decisionGates?([evaluateDecisionGates(a,concepts,decisionGates),evaluateDecisionGates(b,concepts,decisionGates)] as const):null;
  const gateStates=gates?.map(g=>g.state)??[];
  const stop=preventsConclusion(gateStates);
  const hasBase=templateWeights(concepts,groups).some(g=>g.baseMax>0);
  const delta=(complete(rA)&&complete(rB))?Number(((rB?.finalScore??0)-(rA?.finalScore??0)).toFixed(1)):null;
  const names:[string,string]=[a.title,b.title];
  const shortName=(i:number)=>a.company&&b.company&&a.company!==b.company?sides[i].offer.company:sides[i].offer.title;
  const listedGroups=groups.map(group=>({group,items:concepts.filter(c=>c.groupId===group.id)})).filter(({items})=>items.length>0);
  const selected=listedGroups.find(({group})=>group.id===groupId);
  const closeGroup=()=>setGroupId("");
  const eurosYear=withUnit("€/año");
  const remoteFmt=withUnit("d/sem");
  const hoursFmt=withUnit("h/año");
  const overview:Row[]=[
    {label:"Sueldo fijo bruto",a:dA.fixed,b:dB.fixed,format:money,delta:eurosYear,icon:Wallet,hint:"al año"},
    {label:"Teletrabajo",a:dA.remote,b:dB.remote,format:remoteFmt,delta:remoteFmt,icon:Laptop},
    {label:"Vacaciones",a:dA.vacation,b:dB.vacation,format:withUnit("días"),delta:withUnit("días"),icon:CalendarDays,hint:"al año"},
  ];
  if(dA.commuteMinutes!==null||dB.commuteMinutes!==null)overview.push({label:"Tiempo de ida",a:dA.commuteMinutes===null?null:dA.commuteMinutes/2,b:dB.commuteMinutes===null?null:dB.commuteMinutes/2,format:withUnit("min"),delta:withUnit("min"),icon:Route});
  const more:Row[]=[
    {label:"Distancia de ida",a:dA.commuteKm,b:dB.commuteKm,format:withUnit("km"),delta:withUnit("km")},
    {label:"Tiempo de trayecto al año",a:dA.commuteHours,b:dB.commuteHours,format:hoursFmt,delta:hoursFmt,hint:dA.commuteUsesDefaultDays||dB.commuteUsesDefaultDays?"estimado*":"estimado"},
    {label:"Variable estimado",a:dA.bonus,b:dB.bonus,format:money,delta:eurosYear},
    {label:"Fijo + variable estimado",a:dA.cashTotal,b:dB.cashTotal,format:money,delta:eurosYear},
    {label:"Horas de trabajo al año",a:dA.annualHours,b:dB.annualHours,format:hoursFmt,delta:hoursFmt},
    {label:"Días trabajados al año",a:dA.annualDays,b:dB.annualDays,format:withUnit("días"),delta:withUnit("días")},
    {label:"Sueldo fijo por hora",a:dA.fixedPerHour,b:dB.fixedPerHour,format:withUnit("€/h"),delta:withUnit("€/h")},
    {label:"Combustible",a:gasA,b:gasB,format:eurosYear,delta:eurosYear, hint:"gasto anual estimado"},
    {label:"Valor económico estimado",a:rA?.totalMonetaryValue??null,b:rB?.totalMonetaryValue??null,format:eurosYear,delta:eurosYear,hint:"con los datos disponibles"},
  ];
  const pay:Row[]=[
    overview[0],
    {label:"Bonus objetivo",a:dA.bonus,b:dB.bonus,format:money,delta:eurosYear,hint:"no garantizado"},
    {label:"Combustible si vas en coche",a:gasA,b:gasB,format:eurosYear,delta:eurosYear,hint:"coste estimado"},
  ];
  const infoA=comparisonOneOffs(a,concepts),infoB=comparisonOneOffs(b,concepts);
  const contextRows:Row[]=[
    ...(infoA.signOn!==null||infoB.signOn!==null?[{label:"Pago de incorporación",a:infoA.signOn,b:infoB.signOn,format:money,hint:"solo una vez"}]:[]),
    ...(infoA.training!==null||infoB.training!==null?[{label:"Presupuesto de formación",a:infoA.training,b:infoB.training,format:money,hint:"no es sueldo"}]:[]),
  ];
  const weeklyFmt=withUnit("h/sem");
  const [officeA,officeB]=[a,b].map(confirmedOfficeDaysPerWeek);
  const daily:Row[]=[
    {...overview[1],a:officeA===null?null:5-officeA,b:officeB===null?null:5-officeB},
    overview[2],
    {label:"Trayecto semanal",a:dA.commuteHoursWeek,b:dB.commuteHoursWeek,format:weeklyFmt,delta:weeklyFmt,icon:Route},
  ];
  const commuteAnnual=(d:typeof dA)=>d.commuteHoursWeek===null?null:d.commuteHoursWeek*(d.annualDays??220)/5;
  const dailyMore=[
    ...overview.slice(3),more[0],
    {label:"Tiempo de trayecto al año",a:commuteAnnual(dA),b:commuteAnnual(dB),format:hoursFmt,delta:hoursFmt,hint:"estimado"},
    ...more.slice(4,7),
  ];
  const switchView=(next:View)=>{
    setView(next);
    if(view!==next)window.scrollTo({top:0,behavior:"instant"});
  };
  return <div className="space-y-2">
    <section aria-label="Puestos comparados" className="space-y-2 rounded-2xl border border-border bg-card px-3 pb-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-black tracking-tight">Comparativa</h2>
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-bold text-muted-foreground hover:bg-muted"
          onClick={onSwap}><ArrowLeftRight aria-hidden="true" size={14}/> Intercambiar</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {sides.map(({offer,result},i)=><div key={i} className={`flex min-w-0 flex-col overflow-hidden rounded-xl border ${i?"border-primary/30 bg-primary/5":"border-border bg-muted/40"}`}>
          <button type="button" aria-label={`Cambiar ${offer.title}, ${offer.company}`} aria-haspopup="dialog"
            onClick={()=>setPicker(i===0?0:1)} className="flex min-h-11 min-w-0 items-start justify-between gap-1 px-2 py-2 text-left hover:bg-muted">
            <span className="min-w-0">
              <span className="line-clamp-2 min-h-[2.5em] break-words text-sm font-black leading-tight">{offer.title}</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{offer.company}</span>
            </span>
            <ChevronDown aria-hidden="true" size={14} className="mt-0.5 shrink-0 text-muted-foreground"/>
          </button>
          <div className="mt-auto space-y-1 px-2 pb-2">
            <div className={`break-words leading-tight ${hasExtras?"min-h-12":""}`}>
              {decisionGates&&baseScoreInterval(result)?<ProvisionalInterval result={result}/>:<ScoreLabel result={result}/>}
            </div>
            <Meter value={result?.compositeScore} tone={i?"bg-primary":"bg-muted-foreground/60"} height="h-1"/>
            <span className="block min-h-4 break-words text-[11px] leading-tight text-muted-foreground">{result?.missingRequired?`Provisional · ${result.missingRequired} sin dato`:!gates&&offer.isCurrent?"Puesto actual":" "}</span>
            {gates&&<GatePill state={gates[i].state}/>}
          </div>
        </div>)}
      </div>
      {gates&&<DecisionGateDetails results={gates} names={names} onEdit={onEditGates}/>}
      <p className="flex items-center gap-2 rounded-lg bg-primary/5 px-2.5 py-2 text-xs" aria-live="polite">
        <Gauge aria-hidden="true" size={15} className="shrink-0 text-primary"/>
        {stop?(gateStates.includes("fails")?"Hay una oferta que no cumple tus mínimos. La nota no los compensa.":"Falta confirmar algún mínimo antes de sacar una conclusión."):!hasBase?"No hay conceptos con peso base. Puedes ajustar la plantilla en Configuración.":delta===null?"Comparación provisional: faltan datos.":delta===0?"Misma nota total con tus pesos.":<span className="min-w-0 break-words"><strong>{shortName(delta>0?1:0)} suma {pointsText(Math.abs(delta))} pt más</strong> con tus pesos{(rA?.extraPoints||rB?.extraPoints)?", incluidos los extras":""}.</span>}
      </p>
    </section>

    <span ref={marker} className="block h-px" aria-hidden="true"/>
    <nav aria-label="Vistas de la comparativa" className="sticky top-[calc(2.25rem+env(safe-area-inset-top))] z-20 grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs sm:top-[calc(5.625rem+env(safe-area-inset-top))] sm:rounded-full">
      <button type="button" aria-pressed={view==="summary"} aria-controls="job-compare-summary" className={pill} onClick={()=>switchView("summary")}><Wallet size={15} aria-hidden="true"/> Resumen</button>
      <button type="button" aria-pressed={view==="score"} aria-controls="job-compare-score" className={pill} onClick={()=>switchView("score")}><List size={15} aria-hidden="true"/> Puntuación</button>
      {condensed&&<div className="col-span-2 grid min-w-0 grid-cols-2 gap-1 border-t border-border/70 pt-1 sm:hidden" aria-label="Puestos seleccionados">
        {sides.map(({offer},i)=><button type="button" key={offer.id} onClick={()=>setPicker(i===0?0:1)}
          aria-label={`Elegir otro puesto en lugar de ${offer.title}`} aria-haspopup="dialog"
          className="flex min-h-11 min-w-0 items-center gap-1 rounded-lg px-1.5 text-left text-xs font-bold hover:bg-muted">
          <span className={`size-1.5 shrink-0 rounded-full ${i?"bg-primary":"bg-muted-foreground"}`} aria-hidden="true"/>
          <span className="min-w-0 flex-1 truncate">{shortName(i)}</span><ChevronDown size={12} className="shrink-0 text-muted-foreground" aria-hidden="true"/>
        </button>)}
      </div>}
    </nav>

    <section id="job-compare-summary" aria-label="Resumen de la comparativa" hidden={view!=="summary"} className="overflow-hidden rounded-xl border border-border bg-card">
      {view==="summary"&&<>
        {decisionGates?<div>
          <h2 className="border-b border-border/70 bg-muted/40 px-3 py-2 text-sm font-black">Dinero y beneficios</h2>
          <ComparisonRows rows={pay} names={names}/>
          <p className="px-3 pb-2 text-[11px] text-muted-foreground">Importes brutos anuales, no sueldo neto. «—» significa que falta el dato. El coste no se resta del sueldo.</p>
          <DecisionBenefits offers={[a,b]} concepts={concepts} money={eurosYear}/>
          {contextRows.length>0&&<Fold inset label="Pagos puntuales y presupuesto" meta="No son fijo"><ComparisonRows rows={contextRows} names={names}/></Fold>}
          <h2 className="border-y border-border/70 bg-muted/40 px-3 py-2 text-sm font-black">Tiempo y conciliación</h2>
          <ComparisonRows rows={showMore?[...daily,...dailyMore]:daily} names={names}/>
          {showMore&&<p className="px-3 pb-2 text-[11px] text-muted-foreground">Combustible: {fuelSummary(fuel)}. Usamos 220 días laborables cuando no hay calendario informado.</p>}
        </div>:<>
          <ComparisonRows rows={showMore?[...overview,...more]:overview} names={names}/>
          {showMore&&(dA.commuteUsesDefaultDays||dB.commuteUsesDefaultDays)&&<p className="px-2.5 py-1 text-[11px] text-muted-foreground">* Trayecto estimado sobre 220 días laborables si falta el calendario.</p>}
          {showMore&&<p className="px-2.5 py-1 text-[11px] text-muted-foreground">Combustible: {fuelSummary(fuel)}. El valor estimado no es el sueldo neto: incluye los beneficios valorados y solo descuenta combustible si se conoce.</p>}
        </>}
        <button type="button" aria-expanded={showMore} onClick={()=>{setShowMore(!showMore);}}
          className="flex min-h-11 w-full items-center justify-center gap-1 border-t border-border/70 px-2 text-xs font-bold text-primary hover:bg-muted">
          {showMore?"Ver menos datos":decisionGates?"Ver jornada y trayecto al detalle":"Ver también jornada y costes"}
          {showMore?<ChevronUp aria-hidden="true" size={15}/>:<ChevronDown aria-hidden="true" size={15}/>}
        </button>
      </>}
    </section>

    <section id="job-compare-score" aria-label="Desglose de puntuación" hidden={view!=="score"} className="space-y-2">
      {view==="score"&&<ScoreGroups groups={listedGroups.map(({group})=>group)} sides={sides} onOpen={setGroupId}/>}
    </section>

    {view==="score"&&selected&&<Editor title={selected.group.name} onClose={closeGroup}
      footer={<button type="button" className={primaryButton+" w-full sm:w-auto"} onClick={closeGroup}>Volver a puntuación</button>}>
      <GroupBreakdown group={selected.group} items={selected.items} concepts={concepts} sides={sides} fuel={fuel} formatValue={formatValue}/>
    </Editor>}
    {picker!==null&&<Editor title="Cambiar puesto" onClose={()=>setPicker(null)} footer={<button type="button" className={compactButton+" w-full sm:w-auto"} onClick={()=>setPicker(null)}>Cancelar</button>}>
      <div className="grid gap-1.5">
        {offers.map(offer=>{
          const isCurrentSelection=offer.id===sides[picker].offer.id;
          const isOtherSelection=offer.id===sides[1-picker].offer.id;
          return <button type="button" key={offer.id} disabled={isOtherSelection}
            aria-pressed={isCurrentSelection} onClick={()=>{(picker===0?onA:onB)(offer.id);setPicker(null);}}
            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2 text-left hover:bg-muted disabled:opacity-50 aria-pressed:border-primary/25 aria-pressed:bg-primary/10">
            <span className="min-w-0 break-words"><span className="block font-bold">{offer.title}</span><span className="block text-xs text-muted-foreground">{offer.company}{offer.isCurrent?" · Puesto actual":""}</span></span>
            {(isCurrentSelection||isOtherSelection)&&<span className="shrink-0 text-xs text-muted-foreground">{isCurrentSelection?"Seleccionado":"Ya comparado"}</span>}
          </button>;
        })}
      </div>
    </Editor>}
  </div>;
}

function ProvisionalInterval({result}:{result?:EvaluationResult}){
  const interval=baseScoreInterval(result);
  if(!interval)return null;
  const fmt=(n:number)=>pointsText(Number(n.toFixed(1)));
  return <>
    <strong className="block text-base font-black tabular-nums text-primary">{fmt(interval.low)}–{fmt(interval.high)} <span className="text-[11px] font-medium text-muted-foreground">/ 100</span></strong>
    <p className="text-[11px] text-muted-foreground">Rango de nota base</p>
    {!!result?.extraPoints&&<p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">+{pointsText(result.extraPoints)} extra, aparte</p>}
  </>;
}

const groupScore=(side:Side,id:string)=>side.result?.groupResults.find(g=>g.groupId===id);
const groupPending=(r?:ConceptGroupResult)=>!r||r.criteria.some(c=>!c.isExtra&&c.maxPoints>0&&c.points===null);
function ScoreGroups({groups,sides,onOpen}:{groups:ConceptGroup[];sides:[Side,Side];onOpen:(id:string)=>void}){
  if(!groups.length)return <p className="rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">Aún no hay criterios para mostrar.</p>;
  const rows=groups.map(group=>{
    const values=sides.map(side=>groupScore(side,group.id));
    const maxMissing=values.some(groupPending);
    const difference=maxMissing?null:Number(((values[1]?.basePoints??0)+(values[1]?.extraPoints??0)-(values[0]?.basePoints??0)-(values[0]?.extraPoints??0)).toFixed(1));
    return {group,values,difference};
  });
  const biggest=complete(sides[0].result)&&complete(sides[1].result)
    ?rows.filter(r=>r.difference!==null&&r.difference!==0).reduce<(typeof rows)[number]|null>((best,r)=>!best||Math.abs(r.difference??0)>Math.abs(best.difference??0)?r:best,null)
    :null;
  return <div className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="bg-muted/40 px-2.5 py-2 sm:px-3">
      <h2 className="text-sm font-black">Puntos por grupo</h2>
      
      <div className="mt-2 grid grid-cols-2 gap-3">
        {sides.map(({offer},i)=><span key={offer.id} className="flex min-w-0 items-start gap-1.5 text-xs font-bold">
          <span aria-hidden="true" className={`mt-1 size-2 shrink-0 rounded-full ${i?"bg-primary":"bg-muted-foreground/70"}`}/>
          <span className="line-clamp-2 min-w-0 break-words leading-tight">{offer.title}</span>
        </span>)}
      </div>
    </div>
    <ul className="divide-y divide-border/70 border-t border-border/70">
      {rows.map(({group,values,difference})=>{
        const cap=values[0]?.baseMax??values[1]?.baseMax??0;
        const extrasCap=values.find(Boolean)?.criteria.reduce((sum,c)=>sum+(c.isExtra?c.maxPoints:0),0)??0;
        const extrasOnly=cap===0&&extrasCap>0;
        return <li key={group.id}>
          <button type="button" aria-haspopup="dialog" aria-label={`Ver detalle de ${group.name}`} onClick={()=>onOpen(group.id)}
            className="block min-h-11 w-full space-y-1.5 px-2.5 py-2 text-left hover:bg-muted/50 sm:px-3">
            <span className="flex items-center gap-1.5">
              <strong className="min-w-0 flex-1 break-words text-sm">{group.name}</strong>
              {biggest?.group.id===group.id&&<span className="max-w-[42%] shrink-0 rounded-md bg-primary/10 px-1 py-0.5 text-right text-[11px] leading-tight font-bold text-primary">Mayor diferencia</span>}
              <ChevronRight className="shrink-0 text-muted-foreground" aria-hidden="true" size={16}/>
            </span>
            <span className="grid grid-cols-2 gap-3">
              {values.map((result,i)=>{
                const pending=groupPending(result);
                const n=extrasOnly?result?.extraPoints??0:result?.basePoints??0;
                const max=extrasOnly?extrasCap:cap;
                const lead=difference!==null&&((i===0&&difference<0)||(i===1&&difference>0));
                return <span key={i} className="block min-w-0 space-y-0.5">
                  <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs tabular-nums">
                    {max>0?<span><strong>{extrasOnly?"+":""}{pointsText(n)}</strong><span className="text-muted-foreground"> / {pointsText(max)} pt</span></span>:<span className="text-muted-foreground">Sin peso</span>}
                    {!extrasOnly&&!!result?.extraPoints&&<span className="font-bold text-emerald-700 dark:text-emerald-400">+{pointsText(result.extraPoints)} extra</span>}
                    {pending&&<span className="text-[11px] text-muted-foreground">Provisional</span>}
                  </span>
                  {max>0&&<Meter value={n} max={max} height="h-2" tone={i?(pending?"bg-primary/45":"bg-primary"):(pending?"bg-muted-foreground/35":"bg-muted-foreground/65")}/>}
                  {lead&&<span className="block text-[11px] font-bold text-primary">+{pointsText(Math.abs(difference))} pt de diferencia</span>}
                </span>;
              })}
            </span>
          </button>
        </li>;
      })}
    </ul>
    
  </div>;
}

function GroupBreakdown({group,items,concepts,sides,fuel,formatValue}:{
  group:ConceptGroup;items:Concept[];concepts:Concept[];sides:[Side,Side];fuel:FuelSettings;formatValue:(c:Concept,v:number|boolean|undefined)=>string;
}){
  const scores=sides.map(side=>groupScore(side,group.id));
  const max=scores[0]?.baseMax??scores[1]?.baseMax??0;
  return <div className="overflow-hidden rounded-xl border border-border bg-card">
    <h3 className="px-2.5 pt-2 text-xs font-bold">{max>0?`Reparte hasta ${pointsText(max)} pt en la nota base`:"Sin puntos base en este grupo"}</h3>
    <div className="grid grid-cols-2 gap-2 border-b border-border/70 px-2.5 pb-2 pt-1.5">
      {sides.map(({offer},i)=><div key={offer.id} className={`min-w-0 rounded-lg px-2 py-1 text-xs ${i?"bg-primary/10":"bg-muted/50"}`}>
        <p className="line-clamp-2 break-words font-bold">{offer.title}</p>
        <p className="tabular-nums text-muted-foreground">{pointsText(scores[i]?.basePoints??null)} pt{scores[i]?.extraPoints?` · +${pointsText(scores[i]!.extraPoints)} extra`:""}</p>
      </div>)}
    </div>
    <div className="divide-y divide-border/70">
      {items.map(c=><article key={c.id} className="space-y-1.5 px-2.5 py-2">
        <h4 className="flex flex-wrap items-center gap-1.5 text-sm font-bold"><span className="min-w-0 max-w-full [overflow-wrap:anywhere]">{c.name}</span>{c.optional&&<span className="rounded bg-muted px-1 text-[10px] text-muted-foreground">Extra</span>}</h4>
        {c.description&&<p className="break-words text-xs text-muted-foreground">{c.description}</p>}
        <div className="grid grid-cols-2 gap-2">
          {sides.map(({offer},i)=>{
            const value=objectiveValue(c,offer,fuel,concepts);
            const score=scores[i]?.criteria.find(x=>x.conceptId===c.id);
            const personal=personalOpinion(c,offer),note=offer.conceptNotes?.[c.id];
            const amount=conceptSource(c)!=="value"||c.scoreMode==="personal"?0:calculateConceptMonetaryValue(c,value);
            return <div key={offer.id} className={`min-w-0 space-y-0.5 rounded-lg border p-1.5 text-xs ${i?"border-primary/20 bg-primary/5":"border-border bg-muted/40"}`}>
              <span className="sr-only">{offer.title}: </span>
              <strong className="break-words tabular-nums text-primary">{score?.maxPoints===0?"Sin peso":score?.isExtra?`+${pointsText(score.points)} / ${pointsText(score.maxPoints)} pt`:score?.points===null?"Pendiente":`${pointsText(score?.points??null)} / ${pointsText(score?.maxPoints??null)} pt`}</strong>
              {score&&score.maxPoints>0&&<div className="pb-0.5 pt-1"><Meter value={score.points} max={score.maxPoints} tone={i?"bg-primary":"bg-muted-foreground/65"} height="h-1"/></div>}
              {c.scoreMode!=="personal"&&<p className="break-words"><span className="text-muted-foreground">Dato: </span><strong>{c.objectiveSource==="fuel"&&typeof value==="number"?withUnit("€/año")(value):formatValue(c,value)}</strong></p>}
              {isMonetaryBonus(c)&&typeof offer.annualBonusPercent==="number"&&<p className="break-words text-muted-foreground">{pointsText(offer.annualBonusPercent)} % del bruto fijo</p>}
              {(c.scoreMode==="personal"||c.scoreMode==="both")&&<p className="break-words">Valoración: {pointsText(personal??null)}/10</p>}
              {amount!==0&&c.unit!=="EUR_YEAR"&&<p className="break-words text-muted-foreground">Valor: {withUnit("€/año")(amount)}</p>}
              {score?.score10!=null&&c.scoreMode!=="personal"&&<p className="text-muted-foreground">Nota del concepto: {pointsText(score.score10)}/10</p>}
              {note&&<p className="break-words text-muted-foreground">{note}</p>}
            </div>;
          })}
        </div>
      </article>)}
    </div>
  </div>;
}
