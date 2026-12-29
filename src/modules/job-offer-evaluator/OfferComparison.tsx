"use client";
import {isTrainingAccess} from "./developmentRubric";
import {TEAM_CLIMATE,climateObservation} from "./teamClimate";
import {useEffect,useRef,useState} from "react";
import {ArrowLeftRight, ArrowUpRight, Clock3, BriefcaseBusiness, ChevronDown, ChevronRight, Gauge, List, Wallet, CalendarDays, Route, Laptop, type LucideIcon} from "lucide-react";
import {activeFixedSalaryRange,fixedSalaryRangeText} from "./fixedSalaryRange";
import {isMonetaryBonus,isFixedSalaryConcept} from "./bonusAmount";
import {Editor, Fold, compactButton, primaryButton} from "./OfferLayout";
import {Meter} from "./VisualControls";
import {isPendingScore,pendingScoreText} from "./PendingScore";
import {DecisionBenefits, ComparedOfferGates, GatePill} from "./DecisionComparisonCards";
import {baseScoreInterval,comparisonFuel,comparisonOneOffs,preventsConclusion} from "./decisionComparison";
import {evaluateDecisionGates,type DecisionGates} from "./decisionGates";
import {ScoreLabel, TotalScoreBar, pointsText, scoreScale} from "./PointsBreakdown";
import {conceptSource, objectiveValue,personalOpinion, fuelSummary, calculateConceptMonetaryValue, templateWeights, type FuelSettings} from "./initialData";
import {isMealBenefit,mealBenefit,mealTypes} from "./offerBenefits";
import {careerLevelForOffer} from "./careerRubric";
import {getDecisionMetrics} from "./decisionMetrics";
import type {Concept,ConceptGroup,EvaluationResult,JobOffer} from "./types";

type Side={offer:JobOffer; result?:EvaluationResult};
type Row={label:string;a:number|null;b:number|null;format:(v:number)=>string;display?:readonly [string|undefined,string|undefined];delta?:(v:number)=>string;hint?:string; estimated?:readonly [boolean,boolean]; icon?:LucideIcon};
type View="summary"|"score";
const pill="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary";

const euro=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0});
const money=(n:number)=>euro.format(n);
const withUnit=(unit:string)=>(n:number)=>`${pointsText(n)} ${unit}`;
const signed=(value:number,format:(v:number)=>string)=>(value>0?"+":value<0?"−":"")+format(Math.abs(value));
const complete=(r?:EvaluationResult)=>!!r&&r.finalScore!==null&&r.missingRequired===0;

function ComparisonRows({rows,names}:{rows:Row[];names:[string,string]}){
  return <dl className="divide-y divide-border/70">
    {rows.map(({label,a,b,format,display,delta,hint,estimated,icon:Icon})=>{
      const difference=a!==null&&b!==null?b-a:null;
      const scale=a!==null&&b!==null&&a>=0&&b>=0?Math.max(a,b):0;
      return <div key={label} className="px-3 py-2.5">
        <dt className="flex items-center justify-between gap-2 text-xs font-bold">
          <span className="flex min-w-0 items-center gap-1.5">
            {Icon&&<Icon aria-hidden="true" size={14} className="shrink-0 text-primary"/>}
            <span>{label}{hint&&<span className="ml-1 font-normal text-muted-foreground">{hint}</span>}</span>
          </span>
          {difference!==null&&Math.abs(difference)>1e-8&&delta&&!estimated?.some(Boolean)&&<span className="shrink-0 whitespace-nowrap rounded bg-primary/10 px-1.5 py-0.5 text-[11px] leading-tight text-primary">
            <span className="sr-only">Diferencia de {names[1]} respecto a {names[0]}: </span>{signed(difference,delta)}
          </span>}
        </dt>
        <dd className="mt-1 grid grid-cols-2 gap-3 text-base font-black tabular-nums">
          {[a,b].map((value,i)=><div key={i} className={`min-w-0 break-words ${i?"border-l border-border/70 pl-3":""}`}>
            <span className="sr-only">{names[i]}: </span>
            {value===null?<span className="text-sm font-normal text-muted-foreground"><span aria-hidden="true">—</span><span className="sr-only">Sin dato</span></span>:<>{estimated?.[i]&&<span className="text-xs text-muted-foreground" aria-label="Estimado">≈ </span>}{display?.[i]??format(value)}</>}
            {Icon&&scale>0&&<div className="mt-1.5"><Meter value={value} max={scale} tone={i?"bg-primary":"bg-muted-foreground/65"} height="h-1"/></div>}
          </div>)}
        </dd>
      </div>;
    })}
  </dl>;
}

export function OfferComparison({offers,results,groups,concepts,fuel,mealSaving,aId,bId,onA,onB,onSwap,formatValue,onAdd,decisionGates}:{
  offers:JobOffer[];results:EvaluationResult[];groups:ConceptGroup[];concepts:Concept[];fuel:FuelSettings;mealSaving:number;
  aId:string;bId:string;onA:(id:string)=>void;onB:(id:string)=>void;onSwap:()=>void;
  formatValue:(c:Concept,v:number|boolean|undefined)=>string;onAdd?:()=>void;
  decisionGates:DecisionGates;
}){
  const [view,setView]=useState<View>("summary");
  const [groupId,setGroupId]=useState("");
  const [picker,setPicker]=useState<0|1|null>(null);
  const [gateOfferId,setGateOfferId]=useState("");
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
  const ranges=[activeFixedSalaryRange(a,concepts),activeFixedSalaryRange(b,concepts)] as const;
  const hasRange=ranges.some(Boolean);
  const [gasA,gasB]=[a,b].map(o=>comparisonFuel(o,fuel));
  const gates=[evaluateDecisionGates(a,concepts,decisionGates,fuel,mealSaving),evaluateDecisionGates(b,concepts,decisionGates,fuel,mealSaving)] as const;
  const gateStates=gates.map(g=>g.state);
  const gateIndex=sides.findIndex(({offer})=>offer.id===gateOfferId);
  const stop=preventsConclusion(gateStates);
  const hasBase=templateWeights(concepts,groups).some(g=>g.baseMax>0);
  const delta=(complete(rA)&&complete(rB))?Number(((rB?.finalScore??0)-(rA?.finalScore??0)).toFixed(1)):null;
  const names:[string,string]=[a.title,b.title];
  const shortName=(i:number)=>a.company&&b.company&&a.company!==b.company?sides[i].offer.company:sides[i].offer.title;
  const listedGroups=groups.map(group=>({group,items:concepts.filter(c=>c.groupId===group.id)})).filter(({items})=>items.length>0);
  const selected=listedGroups.find(({group})=>group.id===groupId);
  const closeGroup=()=>setGroupId("");
  const eurosYear=withUnit("€/año");
  const remoteFmt=withUnit("d/semana");
  const hoursFmt=withUnit("h/año");
  const payDetails:Row[]=[
    {label:"Bonus objetivo",a:dA.bonus,b:dB.bonus,format:money,delta:eurosYear,hint:"no garantizado"},
    {label:"Combustible si vas en coche",a:gasA,b:gasB,format:eurosYear,delta:eurosYear,hint:"coste estimado"},
  ];
  const infoA=comparisonOneOffs(a,concepts),infoB=comparisonOneOffs(b,concepts);
  const training=concepts.find(isTrainingAccess);
  const contextRows:Row[]=[
    ...(infoA.signOn!==null||infoB.signOn!==null?[{label:"Pago de incorporación",a:infoA.signOn,b:infoB.signOn,format:money,hint:"solo una vez"}]:[]),
    ...(!training&&(infoA.training!==null||infoB.training!==null)?[{label:"Presupuesto de formación",a:infoA.training,b:infoB.training,format:money,hint:"no es sueldo"}]:[]),
  ];
  const highlights:Row[]=[
    {label:"Sueldo fijo bruto",a:dA.fixed,b:dB.fixed,format:eurosYear,display:[ranges[0]?fixedSalaryRangeText(ranges[0]):undefined,ranges[1]?fixedSalaryRangeText(ranges[1]):undefined],icon:Wallet,hint:hasRange?"barra según mínimo":undefined},
    {label:"Teletrabajo",a:dA.remote,b:dB.remote,format:remoteFmt,icon:Laptop},
    {label:"Trayecto semanal",a:dA.commuteHoursWeek,b:dB.commuteHoursWeek,format:withUnit("h/semana"),icon:Route,hint:"ida y vuelta"},
    {label:"Vacaciones",a:dA.vacation,b:dB.vacation,format:withUnit("días/año"),icon:CalendarDays},
  ];
  const oneWay=(value:number|null)=>value===null?null:value/2;
  const dailyMore:Row[]=[
    {label:"Tiempo de ida",a:oneWay(dA.commuteMinutes),b:oneWay(dB.commuteMinutes),format:withUnit("min"),delta:withUnit("min"),icon:Route},
    {label:"Distancia de ida",a:dA.commuteKm,b:dB.commuteKm,format:withUnit("km"),delta:withUnit("km")},
    {label:"Tiempo de trayecto al año",a:dA.commuteHours,b:dB.commuteHours,format:hoursFmt,delta:hoursFmt,hint:"estimado"},
    {label:"Horas de trabajo al año",a:dA.annualHours,b:dB.annualHours,format:hoursFmt,delta:hoursFmt,estimated:[dA.estimatedHours,dB.estimatedHours]},
    {label:"Días trabajados al año",a:dA.annualDays,b:dB.annualDays,format:withUnit("días"),delta:withUnit("días"),estimated:[dA.estimatedDays,dB.estimatedDays]},
    {label:"Sueldo fijo por hora",a:dA.fixedPerHour,b:dB.fixedPerHour,format:withUnit("€/h"),delta:withUnit("€/h"),estimated:[dA.estimatedHours,dB.estimatedHours]},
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
      <div className="grid grid-cols-2 items-start gap-2">
        {sides.map(({offer,result},i)=>{
          const interval=baseScoreInterval(result);
          return <article aria-label={shortName(i)} key={offer.id} className={`flex min-w-0 flex-col overflow-hidden rounded-xl border ${i?"border-primary/30 bg-primary/5":"border-border bg-muted/40"}`}>
          <button type="button" aria-label={`Cambiar ${offer.title}, ${offer.company}`} aria-haspopup="dialog"
            onClick={()=>setPicker(i===0?0:1)} className="flex min-h-11 min-w-0 items-start justify-between gap-1 px-2 py-2 text-left hover:bg-muted">
            <span className="min-w-0">
              <span className="line-clamp-2 min-h-[2.5em] break-words text-sm font-black leading-tight">{offer.title}</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{offer.company}</span>
            </span>
            <ChevronDown aria-hidden="true" size={14} className="mt-0.5 shrink-0 text-muted-foreground"/>
          </button>
          <div className="space-y-1 px-2 pb-2">
            <div className={`break-words leading-tight ${hasExtras?"min-h-12":""}`}>
              {interval?<ProvisionalInterval result={result}/>:<ScoreLabel result={result}/>}
            </div>
            {!interval&&<TotalScoreBar result={result}/>}
            {!!result?.missingRequired&&<p className="text-[11px] leading-tight text-muted-foreground">{pendingScoreText(result.missingRequired)}</p>}
            <GatePill state={gates[i].state}/>
          </div>
          <button type="button" aria-haspopup="dialog" aria-label={`Ver imprescindibles de ${shortName(i)}`}
            onClick={()=>setGateOfferId(offer.id)} className="mt-auto flex min-h-11 items-center justify-between gap-1 border-t border-border/70 px-2 text-left text-xs font-bold hover:bg-muted/60">
            Imprescindibles <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
          </button>
        </article>})}
      </div>
      {hasRange&&<p className="text-xs text-muted-foreground">Las puntuaciones e importes de los rangos salariales usan el mínimo.</p>}
      {(view==="summary"||stop)&&<p className="flex items-center gap-2 rounded-lg bg-primary/5 px-2.5 py-2 text-xs" aria-live="polite">
        <Gauge aria-hidden="true" size={15} className="shrink-0 text-primary"/>
        {stop?(gateStates.includes("fails")?"La nota no compensa un imprescindible incumplido.":"Quedan imprescindibles por confirmar."):!hasBase?"No hay conceptos con peso base. Puedes ajustar la plantilla en Configuración.":delta===null?"Aún faltan datos para comparar las notas.":delta===0?"Misma nota total con tus pesos.":<span className="min-w-0 break-words"><strong>{shortName(delta>0?1:0)} suma {pointsText(Math.abs(delta))} pt más</strong> con tus pesos{(rA?.extraPoints||rB?.extraPoints)?", incluidos los extras":""}.</span>}
      </p>}
    </section>

    <span ref={marker} className="block h-px" aria-hidden="true"/>
    <nav aria-label="Vistas de la comparativa" className="sticky top-[calc(2.25rem+env(safe-area-inset-top))] z-20 grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs sm:top-[calc(5.625rem+env(safe-area-inset-top))] sm:rounded-full">
      <button type="button" aria-pressed={view==="summary"} aria-controls="job-compare-summary" className={pill} onClick={()=>switchView("summary")}><Wallet size={15} aria-hidden="true"/> Condiciones</button>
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
        <h2 className="border-b border-border/70 bg-muted/40 px-3 py-2 text-sm font-black">Lo principal</h2>
        <ComparisonRows rows={highlights} names={names}/>
        <div className="space-y-1.5 border-t border-border/70 p-2">
          <Fold quiet label="Bonus y otros importes" icon={Wallet}>
            <ComparisonRows rows={[...payDetails,...contextRows]} names={names}/>
            <p className="px-3 pt-1 text-[11px] text-muted-foreground">Importes brutos. El bonus no está garantizado y la gasolina es un coste estimado.</p>
          </Fold>
          <DecisionBenefits offers={[a,b]} concepts={concepts} money={eurosYear} oneTimeMoney={money} mealSaving={mealSaving}/>
          {training&&<Fold quiet label="Formación">
            <div className="grid grid-cols-2 gap-2">
              {sides.map(({offer},i)=>{
                const level=careerLevelForOffer(training,offer),budget=(i===0?infoA:infoB).training;
                return <div key={offer.id} className="min-w-0 rounded-lg bg-card p-2 text-xs [overflow-wrap:anywhere]">
                  <p className="font-semibold text-muted-foreground">{shortName(i)}</p>
                  <strong className="block">{level?.label??"Acceso por confirmar"}</strong>
                  {budget!==null&&<p className="text-muted-foreground">Presupuesto: {eurosYear(budget)}</p>}
                </div>;
              })}
            </div>
          </Fold>}
          <Fold quiet label="Ver jornada y trayecto al detalle" icon={Route}>
            <ComparisonRows rows={dailyMore} names={names}/>
            <p className="px-3 pt-1 text-[11px] text-muted-foreground">≈ indica una estimación. Para el trayecto, usamos 220 días solo si no hay forma de estimar el calendario. Combustible: {fuelSummary(fuel)}.</p>
          </Fold>
        </div>
      </>}
    </section>

    <section id="job-compare-score" aria-label="Desglose de puntuación" hidden={view!=="score"} className="space-y-2">
      {view==="score"&&<ScoreGroups groups={listedGroups.map(({group})=>group)} sides={sides} names={[shortName(0),shortName(1)]} totalDelta={delta} hasBase={hasBase} onOpen={setGroupId}/>}
    </section>

    {view==="score"&&selected&&<Editor title={selected.group.name} onClose={closeGroup}
      footer={<button type="button" className={primaryButton+" w-full sm:w-auto"} onClick={closeGroup}>Volver a puntuación</button>}>
      <GroupBreakdown group={selected.group} items={selected.items} concepts={concepts} sides={sides} fuel={fuel} mealSaving={mealSaving} formatValue={formatValue}/>
    </Editor>}
    {gateIndex>=0&&<Editor title="Imprescindibles" onClose={()=>setGateOfferId("")}
      footer={<button type="button" className={primaryButton+" w-full sm:w-auto"} onClick={()=>setGateOfferId("")}>Volver a comparar</button>}>
      <ComparedOfferGates result={gates[gateIndex]} title={sides[gateIndex].offer.title} company={sides[gateIndex].offer.company}/>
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
  const extras=result?.extraPoints??0;
  const fmt=(n:number)=>pointsText(Number(n.toFixed(2)));
  return <>
    <span className="block text-[11px] font-semibold text-muted-foreground">Rango de nota total</span>
    <strong className="block text-base font-black tabular-nums text-primary">{fmt(interval.low+extras)}–{fmt(interval.high+extras)} <span className="whitespace-nowrap text-[11px] font-medium text-muted-foreground">/ {pointsText(scoreScale(result).totalMax)}</span></strong>
    {extras>0&&<p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Incluye +{pointsText(extras)} extra</p>}
  </>;
}

const groupScore=(side:Side,id:string)=>side.result?.groupResults.find(g=>g.groupId===id);
const comparisonTone=["bg-muted-foreground/75","bg-primary"] as const;
const roundedPoints=(n:number)=>Number(n.toFixed(2));
function ScoreGroups({groups,sides,names,totalDelta,hasBase,onOpen}:{groups:ConceptGroup[];sides:[Side,Side];names:[string,string];totalDelta:number|null;hasBase:boolean;onOpen:(id:string)=>void}){
  if(!groups.length)return <p className="rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">Aún no hay criterios para mostrar.</p>;
  const rows=groups.map(group=>{
    const values=sides.map(side=>groupScore(side,group.id));
    const pending=values.map(value=>value?.criteria.filter(isPendingScore)??[]);
    const extraCap=values.find(Boolean)?.criteria.reduce((sum,c)=>sum+(c.isExtra?c.maxPoints:0),0)??0;
    const baseCap=values.find(Boolean)?.baseMax??0;
    const difference=values.every(Boolean)&&pending.every(items=>!items.length)
      ?roundedPoints((values[1]!.basePoints+values[1]!.extraPoints)-(values[0]!.basePoints+values[0]!.extraPoints)):null;
    return {group,values,pending,baseCap,extraCap,difference};
  });
  const hasExtras=rows.some(row=>row.values.some(value=>!!value?.extraPoints));
  const hasPending=rows.some(row=>row.pending.some(items=>items.length>0));
  const pendingGroups=rows.filter(row=>row.pending.some(items=>items.length>0)).length;
  const leader=totalDelta===null||totalDelta===0?null:names[totalDelta>0?1:0];
  const highlights=names.flatMap((name,i)=>{
    const best=rows.reduce<(typeof rows)[number]|null>((selected,row)=>{
      if(row.difference===null||row.difference===0||(row.difference>0?1:0)!==i)return selected;
      return !selected||Math.abs(row.difference)>Math.abs(selected.difference??0)?row:selected;
    },null);
    return best?[{name,group:best.group,difference:Math.abs(best.difference??0),tone:comparisonTone[i]}]:[];
  });
  return <>
    <section aria-label="Puntuación de un vistazo" className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-2.5 sm:p-3">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          {pendingGroups>0?<Clock3 size={18} aria-hidden="true"/>:<Gauge size={18} aria-hidden="true"/>}
        </span>
        <div className="min-w-0">
          <h2 className="text-[11px] font-semibold text-muted-foreground">De un vistazo</h2>
          <p className="text-sm font-black [overflow-wrap:anywhere]">{leader?`${leader} suma ${pointsText(Math.abs(totalDelta ?? 0))} pt más`:totalDelta===0?"Empate en la nota total":!hasBase?"Sin criterios con peso base":"Aún no hay una nota final"}</p>
          {pendingGroups>0&&<p className="text-[11px] text-muted-foreground">Faltan datos en {pendingGroups} de {rows.length} grupos.</p>}
        </div>
      </div>
      {highlights.length>0&&<div className={`grid gap-1.5 ${highlights.length>1?"grid-cols-2":""}`}>
        {highlights.map(({name,group,difference,tone})=><button type="button" key={group.id} aria-haspopup="dialog"
          aria-label={`Abrir ${group.name}, mayor ventaja de ${name}`} onClick={()=>onOpen(group.id)}
          className="min-w-0 rounded-lg border border-border/70 bg-card px-2 py-1.5 text-left hover:bg-muted">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <span className={`size-1.5 shrink-0 rounded-full ${tone}`} aria-hidden="true"/>
            <span className="min-w-0 truncate">Ventaja de {name}</span>
          </span>
          <span className="block text-xs font-bold leading-tight [overflow-wrap:anywhere]">{group.name}</span>
          <span className="inline-flex items-center gap-0.5 text-xs font-black text-primary"><ArrowUpRight size={13} aria-hidden="true"/>+{pointsText(difference)} pt</span>
        </button>)}
      </div>}
    </section>
    <div className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="space-y-1.5 bg-muted/40 px-2.5 py-2 sm:px-3">
      <h2 className="text-sm font-black">Puntos por grupo</h2>
      {(hasExtras||hasPending)&&<p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
        {hasExtras&&<span>La nota incluye <span className="font-bold text-emerald-700 dark:text-emerald-400">extras en verde</span></span>}
        {hasPending&&<span><span className="font-bold text-amber-800 dark:text-amber-400">Rayado</span> · puntos aún por confirmar</span>}
      </p>}
    </div>
    <ul className="divide-y divide-border/70 border-t border-border/70">
      {rows.map(({group,values,pending,baseCap,extraCap,difference})=>{
        const scale=baseCap+extraCap;
        const percent=(n:number)=>`${scale>0?Math.min(100,Math.max(0,100*n/scale)):0}%`;
        const leader=difference&&names[difference>0?1:0];
        const scores=values.map((result,i)=>{
          const base=result?.basePoints??0,extras=result?.extraPoints??0;
          const unknown=pending[i].reduce((sum,c)=>sum+c.maxPoints,0);
          const upper=roundedPoints(Math.min(baseCap,base+unknown)+extras);
          const lower=roundedPoints(base+extras);
          const label=result?`${pointsText(lower)}${unknown>0?`–${pointsText(upper)}`:""} pt`:"—";
          return {base,extras,unknown,label};
        });
        const accessibleScores=scale>0?scores.map(({label,unknown},i)=>
          `${names[i]}: ${label}${unknown>0?`, ${pendingScoreText(pending[i].length)}`:""}`).join("; "):"Sin peso";
        return <li key={group.id}>
          <button type="button" aria-haspopup="dialog" aria-label={`Ver detalle de ${group.name}. ${accessibleScores}`} onClick={()=>onOpen(group.id)}
            className="block min-h-11 w-full space-y-1.5 px-2.5 py-2 text-left hover:bg-muted/50 sm:px-3">
            <span className="flex items-center gap-1.5">
              <strong className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{group.name}</strong>
              <span className="shrink-0 text-[11px] font-medium text-muted-foreground">{baseCap>0?`${pointsText(roundedPoints(baseCap))} pt base`:extraCap>0?"Solo extras":"Sin peso"}</span>
              <ChevronRight className="shrink-0 text-muted-foreground" aria-hidden="true" size={16}/>
            </span>
            {scale>0&&<span className="grid gap-1.5">
              {scores.map(({base,extras,unknown,label},i)=><span key={i} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_6rem] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,4fr)_6rem]">
                  <span className="truncate text-[11px] font-semibold" title={names[i]}>{names[i]}</span>
                  <span aria-hidden="true" className="flex h-2.5 overflow-hidden rounded-full bg-muted-foreground/15">
                    <span className={comparisonTone[i]} style={{width:percent(base)}}/>
                    <span className="bg-emerald-500" style={{width:percent(extras)}}/>
                    <span className="bg-amber-500/15 text-amber-700/45 [background-image:repeating-linear-gradient(135deg,currentColor_0_1px,transparent_1px_4px)] dark:text-amber-400/45" style={{width:percent(unknown)}}/>
                  </span>
                  <span className="whitespace-nowrap text-right text-[11px] font-bold tabular-nums sm:text-xs">
                    {label}
                  </span>
                </span>)}
            </span>}
            {leader&&<span className="block text-[11px] font-semibold text-primary [overflow-wrap:anywhere]">+{pointsText(Math.abs(difference!))} pt · {leader}</span>}
          </button>
        </li>;
      })}
    </ul>
  </div></>;
}

function GroupBreakdown({group,items,concepts,sides,fuel,mealSaving,formatValue}:{
  group:ConceptGroup;items:Concept[];concepts:Concept[];sides:[Side,Side];fuel:FuelSettings;mealSaving:number;formatValue:(c:Concept,v:number|boolean|undefined)=>string;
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
            const value=objectiveValue(c,offer,fuel,concepts,mealSaving);
            const range=isFixedSalaryConcept(c)?activeFixedSalaryRange(offer,concepts):undefined;
            const meal=isMealBenefit(c)?mealBenefit(offer,c,mealSaving):null;
            const score=scores[i]?.criteria.find(x=>x.conceptId===c.id);
            const personal=personalOpinion(c,offer),note=offer.conceptNotes?.[c.id];
            const amount=conceptSource(c)!=="value"||c.scoreMode==="personal"?0:calculateConceptMonetaryValue(c,value);
            return <div key={offer.id} className={`min-w-0 space-y-0.5 rounded-lg border p-1.5 text-xs ${i?"border-primary/20 bg-primary/5":"border-border bg-muted/40"}`}>
              <span className="sr-only">{offer.title}: </span>
              <strong className={`break-words tabular-nums ${score&&isPendingScore(score)?"text-amber-800 dark:text-amber-400":"text-primary"}`}>{score?.maxPoints===0?"Sin peso":score?.isExtra?`+${pointsText(score.points)} / ${pointsText(score.maxPoints)} pt`:score?.points===null?"Pendiente":`${pointsText(score?.points??null)} / ${pointsText(score?.maxPoints??null)} pt`}</strong>
              {score&&score.maxPoints>0&&<div className="pb-0.5 pt-1"><Meter value={score.points} max={score.maxPoints} tone={i?"bg-primary":"bg-muted-foreground/65"} height="h-1"/></div>}
              {c.scoreMode!=="personal"&&<p className="break-words"><span className="text-muted-foreground">Dato: </span><strong>{meal&&meal.kind!==null?`${mealTypes[meal.kind]}${meal.kind!==0?(meal.annual===null?" · valor por estimar":` · ${withUnit("€/año")(meal.annual)}`):""}`:c.objectiveSource==="fuel"&&typeof value==="number"?withUnit("€/año")(value):range?fixedSalaryRangeText(range,c.unit):formatValue(c,value)}</strong></p>}
              {isMonetaryBonus(c)&&typeof offer.annualBonusPercent==="number"&&<p className="break-words text-muted-foreground">{pointsText(offer.annualBonusPercent)} % del bruto fijo</p>}
              {(c.scoreMode==="personal"||c.scoreMode==="both")&&<p className="break-words">{careerLevelForOffer(c,offer)?.label??(c.id===TEAM_CLIMATE?(personal==null?"Valoración pendiente":<>{climateObservation(offer.isCurrent)}: <span className="whitespace-nowrap tabular-nums">{pointsText(personal)}/10</span></>):<>Valoración: <span className="whitespace-nowrap tabular-nums">{pointsText(personal??null)}/10</span></>)}</p>}
              {amount!==0&&c.unit!=="EUR_YEAR"&&<p className="break-words text-muted-foreground">Valor: {withUnit("€/año")(amount)}</p>}
              {score?.score10!=null&&c.scoreMode!=="personal"&&<p className="text-muted-foreground">Nota del concepto: <span className="whitespace-nowrap tabular-nums">{pointsText(score.score10)}/10</span></p>}
              {note&&<p className="break-words text-muted-foreground">{note}</p>}
            </div>;
          })}
        </div>
      </article>)}
    </div>
  </div>;
}
