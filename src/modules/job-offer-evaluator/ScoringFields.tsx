"use client";
import {useId} from "react";
import {Hash, Heart, Layers, Gauge, Gift, ArrowRight} from "lucide-react";
import type { Concept, ObjectiveSource, ScoreMode } from "./types";
import {careerLevels} from "./careerRubric";
import {CurveFields} from "./CurveFields";
import {Meter} from "./VisualControls";
import {compactButton,Fold} from "./OfferLayout";
import {MARKET_ANCHORS,marketCompatible} from "./marketBenchmark";
import { pointsText } from "./PointsBreakdown";
import { conceptSource, routeSourceUnit, scoreScale } from "./initialData";

export const inputStyle = "w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary";
const unitNames: Record<Concept["unit"], string> = {
  EUR_YEAR:"€/año", EUR_MONTH:"€/mes", DAYS_YEAR:"días/año", DAYS_WEEK:"días/semana",
  MINUTES_DAY:"min/día", HOURS_WEEK:"h/semana", KM:"km de ida", SCORE_10:"puntos", BOOLEAN:"Sí / No", CUSTOM:"Unidad propia",
};
export function conceptUnitText(concept:Concept):string|undefined {
  const source=conceptSource(concept);
  if(source!=="value")return unitNames[routeSourceUnit[source]];
  return concept.unit==="CUSTOM"?concept.customUnit?.trim()||undefined:unitNames[concept.unit];
}
export const scoreModeNames: Record<ScoreMode,string> = {
  objective:"Dato medible", personal:"Mi valoración", both:"Dato + valoración",
};

const sectionStyle="space-y-2 rounded-xl border border-border bg-muted/50 p-3";
const choiceStyle="flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-border bg-background px-1.5 py-2 text-center has-checked:border-primary/45 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary";
const examples: Record<Concept["unit"],string>={
  EUR_YEAR:"600 €/año",EUR_MONTH:"100 €/mes",DAYS_YEAR:"30 días/año",DAYS_WEEK:"2 días/sem.",
  MINUTES_DAY:"35 min/día",HOURS_WEEK:"4 h/semana",KM:"12 km de ida",SCORE_10:"7 puntos",BOOLEAN:"Sí",CUSTOM:"10",
};
const unitGroups:readonly {label:string;units:readonly Concept["unit"][]}[]=[
  {label:"Dinero",units:["EUR_YEAR","EUR_MONTH"]},
  {label:"Tiempo y distancia",units:["DAYS_YEAR","DAYS_WEEK","MINUTES_DAY","HOURS_WEEK","KM"]},
  {label:"Otras unidades",units:["SCORE_10","BOOLEAN","CUSTOM"]},
];
const measuredSources:readonly {key:ObjectiveSource;title:string;description:string;example:string}[]=[
  {key:"commute_week",title:"Tiempo por semana",description:"Cuenta los días de oficina",example:"30 min de ida × 2 × 3 días de oficina = 3 h a la semana."},
  {key:"commute_time",title:"Tiempo por día de oficina",description:"Suma la ida y la vuelta",example:"30 min de ida = 60 min de ida y vuelta por día presencial."},
  {key:"commute_distance",title:"Distancia de ida",description:"Solo kilómetros de ida",example:"12 km de ida = 12 km para puntuar, aunque cambien los días de oficina."},
  {key:"fuel",title:"Gasto en gasolina",description:"Estimación en € al año",example:"Se calcula con los kilómetros, los días de oficina y tus ajustes de combustible."},
  {key:"value",title:"Dato de la oferta",description:"Lo escribo yo",example:"La nota usa el valor que escribas en cada oferta."},
];
const percentages=(n:number)=>Math.max(0,Math.min(100,n));

function SliderField({label,value,max,onChange,unit=""}:{
  label:string;value:number;max:number;onChange:(n:number)=>void;unit?:string;
}){
  const id=useId();
  return <div>
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="min-w-0 font-semibold">{label}</label>
      <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
        <input id={id} className="w-16 rounded-lg border border-border bg-background px-1 text-center font-bold tabular-nums text-foreground"
          type="number" step="any" min={0} max={max} value={value}
          onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n))onChange(Math.max(0,Math.min(max,n)));}}/>
        {unit}
      </span>
    </div>
    <input type="range" min={0} max={max} step={0.1} value={value} aria-label={`Ajustar ${label.toLocaleLowerCase("es")}`}
      className="block h-11 w-full cursor-pointer accent-primary" onChange={e=>onChange(Number(e.target.value))}/>
  </div>;
}

export function ScoringFields({concept, update, section, maxPoints}: {concept:Concept; update:(patch:Partial<Concept>)=>void;section:"data"|"points";maxPoints?:number}) {
  const mode=concept.scoreMode??"objective", source=conceptSource(concept), linked=source!=="value", [zero,ten]=scoreScale(concept);
  const unit=conceptUnitText(concept)??"unidades";
  const example=source==="fuel"?"400 €/año":source==="commute_time"?"120 min/día":source==="commute_week"?"4 h/semana":source==="commute_distance"?"12 km de ida":concept.unit==="CUSTOM"?`10 ${unit}`:(examples[concept.unit]??`10 ${unit}`);
  const binary=!linked&&concept.unit==="BOOLEAN";
  const canonicalTelework=concept.id==="c_telework";
  const builtInRoute=concept.id==="c_commute";
  const method=concept.scoreFunction??"linear";
  const points=concept.scorePoints??[{value:zero,score:0},{value:ten,score:10}];
  const personalShare=percentages(concept.personalWeight??50);
  const rubric=careerLevels(concept);
  const scope=useId();
  const sourceGuide=measuredSources.find(entry=>entry.key===source);
  const routeOptions=<fieldset className="min-w-0 space-y-1.5">
    <legend className="mb-1.5 text-xs font-semibold">{builtInRoute?"¿Qué quieres valorar del trayecto?":"Origen del dato"}</legend>
    {builtInRoute&&<p className="text-xs text-muted-foreground">{mode==="both"?"La medida elegida se usa para la parte de datos de la nota. Tu valoración personal va aparte.":"La nota se calcula con esta medida, a partir de la ruta guardada en cada oferta."}</p>}
    <div className="grid grid-cols-2 gap-1.5">
      {measuredSources.filter(({key})=>!builtInRoute||key!=="value").map(({key,title,description})=><label key={key} className={choiceStyle}>
        <input className="sr-only" type="radio" name={`${scope}-source`} checked={source===key} onChange={()=>
          update({objectiveSource:key,unit:key==="value"?concept.unit:routeSourceUnit[key],scoreZero:undefined,scoreTen:undefined,scoreFunction:"linear",scorePoints:undefined})}/>
        <span className="text-xs font-bold">{title}</span><span className="text-[11px] leading-tight text-muted-foreground">{description}</span>
      </label>)}
    </div>
    {builtInRoute&&sourceGuide&&<p aria-live="polite" className="rounded-lg bg-primary/5 px-2.5 py-2 text-xs">
      <strong>{sourceGuide.title}:</strong> {sourceGuide.example}
    </p>}
  </fieldset>;


  if(section==="data")return <div className="space-y-3">
    <fieldset>
      <legend className="mb-2 font-bold">2. Qué vas a rellenar</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {([{key:"objective",label:"Dato",Icon:Hash},{key:"personal",label:"Valoración",Icon:Heart},{key:"both",label:"Ambos",Icon:Layers}] as const).map(({key,label,Icon})=>(
          <label key={key} className={choiceStyle}>
            <input className="sr-only" type="radio" name="score-mode" value={key} checked={mode===key} onChange={()=>update({scoreMode:key})}/>
            <Icon aria-hidden="true" size={17}/><span className="text-xs font-bold">{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
    <div className="rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-2" aria-label="Ejemplo de ficha">
      <p className="text-xs font-bold text-muted-foreground">Ejemplo en una oferta</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {mode!=="personal"&&<span className="min-w-0 break-words rounded-md bg-background px-2 py-1 text-xs">{linked?"De la ruta":"Dato"} <strong>{example}</strong></span>}
        {mode!=="objective"&&<span className="rounded-md bg-background px-2 py-1 text-xs">{rubric?"Situación confirmada":<>Mi valoración <strong className="whitespace-nowrap">8/10</strong></>}</span>}
      </div>
    </div>
    {mode!=="personal"&&<div className="grid gap-2 sm:grid-cols-2">
      {canonicalTelework?<p className="text-xs text-muted-foreground">Se toma de los días de teletrabajo indicados en la modalidad de cada oferta.</p>
        :builtInRoute?routeOptions:<Fold label="Usar datos del trayecto" quiet defaultOpen={linked}
          meta={linked?measuredSources.find(entry=>entry.key===source)?.title:undefined}>{routeOptions}</Fold>}
      {!canonicalTelework&&!linked&&<label className="block min-w-0 space-y-1"><span>Unidad</span>
        <select className={inputStyle} value={concept.unit} onChange={e=>{
          const unit=e.target.value as Concept["unit"];
          const factor=concept.unit==="EUR_MONTH"&&unit==="EUR_YEAR"?12:concept.unit==="EUR_YEAR"&&unit==="EUR_MONTH"?1/12:null;
          update({unit,scoreZero:factor===null?undefined:zero*factor,scoreTen:factor===null?undefined:ten*factor,
            scoreFunction:factor===null?"linear":concept.scoreFunction,
            scorePoints:factor===null?undefined:concept.scorePoints?.map(p=>({...p,value:p.value*factor}))});
        }}>
          {unitGroups.map(({label,units})=><optgroup key={label} label={label}>
            {units.map(v=><option key={v} value={v}>{unitNames[v]}</option>)}
          </optgroup>)}
        </select>
      </label>}
      {!linked&&concept.unit==="CUSTOM"&&<label className="block min-w-0 space-y-1"><span>Nombre de la unidad</span>
        <input className={inputStyle} value={concept.customUnit??""} maxLength={24} placeholder="Ej. horas/mes" onChange={e=>update({customUnit:e.target.value})}/>
      </label>}
    </div>}
    {mode!=="personal"&&linked&&!builtInRoute&&<p className="text-xs text-muted-foreground">{source==="commute_week"?"Se calcula con el tiempo de ida y vuelta y los días presenciales. No hace falta introducirlo por separado.":"Se toma del trayecto de la oferta. Los kilómetros calculan el combustible; el tiempo no se convierte en euros."}</p>}
    {mode!=="personal"&&!linked&&concept.unit!=="EUR_YEAR"&&concept.unit!=="EUR_MONTH"&&<Fold label="Equivalencia en euros" meta="Opcional" nested>
      <p className="mb-2 text-xs text-muted-foreground">Solo afecta al valor anual estimado, no a la puntuación.</p>
      <label className="block space-y-1">Valor económico anual por unidad (€)
        <input className={inputStyle} type="number" step="any" value={concept.monetaryEquivalencePerUnit??0}
          onChange={e=>update({monetaryEquivalencePerUnit:Number(e.target.value)})}/>
      </label>
    </Fold>}
  </div>;

  const salary=marketCompatible(concept);
  const ceiling=concept.optional?(concept.bonusPoints??3):(maxPoints??0);
  return <div className="space-y-3">
    <section className={sectionStyle} aria-label="Aportación a la nota">
      <fieldset>
        <legend className="mb-2 font-bold">1. Cómo cuenta</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {([{extra:false,label:"Nota base",hint:"Tiene peso en el grupo",Icon:Gauge},{extra:true,label:"Extra opcional",hint:"Solo suma si existe",Icon:Gift}] as const).map(({extra,label,hint,Icon})=>(
            <label key={label} className={choiceStyle}>
              <input className="sr-only" type="radio" name="score-kind" checked={!!concept.optional===extra} onChange={()=>update({optional:extra})}/>
              <Icon size={16} aria-hidden="true"/>
              <span className="text-xs font-bold">{label}</span><span className="text-[11px] leading-tight text-muted-foreground">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {concept.optional
        ?<SliderField label="Máximo de puntos extra" value={concept.bonusPoints??3} max={20} unit="pt" onChange={bonusPoints=>update({bonusPoints})}/>
        :<SliderField label="Peso dentro del grupo" value={concept.weight} max={10} unit="/ 10" onChange={weight=>update({weight})}/>}
      <div className="space-y-1.5 rounded-lg bg-primary/5 px-2.5 py-2">
      <p className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
        <span>{concept.optional?"Tope de puntos extra":"Tope de puntos en la nota base"}</span>
        <strong className="text-sm tabular-nums text-primary">{concept.optional?"+":""}{pointsText(ceiling)} pt</strong>
      </p>
      <Meter value={ceiling} max={concept.optional?20:100}/>
      </div>
    </section>
    <section className={sectionStyle} aria-label="Cómo se convierte a una nota">
      <h3 className="font-bold">{salary?"2. Baremo salarial":"2. Cómo se convierte a una nota"}</h3>
      {salary&&<p className="text-xs text-muted-foreground">Convierte el salario bruto fijo anual en una nota de 0 a 10. No incluye bonus ni beneficios.</p>}
      {builtInRoute&&mode!=="personal"&&sourceGuide&&<p className="rounded-lg bg-primary/5 px-2.5 py-2 text-xs">
        Esta regla usa <strong>{sourceGuide.title.toLocaleLowerCase("es")}</strong>. {sourceGuide.example}
      </p>}
      {mode==="personal"?rubric?<Fold label="Ver opciones y notas" quiet>
        <dl className="divide-y divide-border/70">
          {rubric.map(({label,score})=><div key={score} className="flex items-center justify-between gap-2 px-1 py-1.5 text-xs">
            <dt className="min-w-0 break-words">{label}</dt><dd className="shrink-0 whitespace-nowrap font-bold text-primary">{score}/10</dd>
          </div>)}
        </dl>
      </Fold>:<p className="text-xs text-muted-foreground">Un <span className="whitespace-nowrap">8/10</span> aporta {pointsText(ceiling*0.8)} de {pointsText(ceiling)} puntos.</p>
      :binary?<div className="space-y-2">
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold">Respuesta que vale <span className="whitespace-nowrap">10/10</span></legend>
          <div className="grid grid-cols-2 gap-1.5">
            {[true,false].map(positive=><label key={String(positive)} className={choiceStyle+" min-h-11 text-xs font-bold"}>
              <input className="sr-only" type="radio" name={`${scope}-positive`} checked={concept.isPositive===positive}
                onChange={()=>update({isPositive:positive,scoreZero:undefined,scoreTen:undefined})}/>
              {positive?"Sí":"No"}
            </label>)}
          </div>
        </fieldset>
        <p className="text-xs text-muted-foreground">La otra respuesta vale <span className="whitespace-nowrap">0/10</span>.</p>
      </div>:<>
        <fieldset>
          <legend className="mb-1 text-xs font-semibold">Forma de puntuar</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {([{id:"linear",label:"Lineal"},{id:"curve",label:"Por tramos"},{id:"steps",label:"Escalones"}] as const).map(({id,label})=><label key={id} className={choiceStyle+" min-h-11 text-xs font-bold"}>
              <input className="sr-only" type="radio" name="score-function" checked={method===id} onChange={()=>update({scoreFunction:id,scorePoints:id==="linear"?concept.scorePoints:points})}/>
              {label}
            </label>)}
          </div>
        </fieldset>
        {method!=="linear"?<CurveFields points={points} kind={method} telework={canonicalTelework} unit={unit} collapsePoints={salary} onChange={scorePoints=>update({scorePoints})}/>:<>
        <p className="text-xs text-muted-foreground">Elige qué dato vale 0 y cuál vale 10.</p>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          {([{note:"0/10",value:zero,key:"scoreZero"},{note:"10/10",value:ten,key:"scoreTen"}] as const).map(({note,value,key},i)=>(
            <div className="contents" key={key}>
              {i===1&&<ArrowRight className="mt-4 shrink-0 text-muted-foreground" aria-hidden="true" size={15}/>}
              <label className="block min-w-0 space-y-1">
                <span className="block whitespace-nowrap text-xs font-bold text-primary">{note}</span>
                <input aria-label={`Dato que equivale a ${note}`} className={inputStyle} type="number" step="any" value={concept[key]??value}
                  onChange={e=>update({[key]:e.target.value===""?undefined:Number(e.target.value)})}/>
              </label>
            </div>
          ))}
        </div>
        {zero!==ten&&<div className="space-y-1 rounded-xl border border-border bg-card p-2.5" role="img"
          aria-label={ten<zero?"Al subir el valor, la nota baja":"Al subir el valor, la nota sube"}>
          <svg aria-hidden="true" className="block h-12 w-full text-primary" viewBox="0 0 240 50" preserveAspectRatio="none">
            <path d="M4 5H236M4 25H236M4 45H236" stroke="currentColor" strokeOpacity=".16" fill="none" vectorEffect="non-scaling-stroke"/>
            <path d={ten<zero?"M8 6L232 44":"M8 44L232 6"} stroke="currentColor" strokeWidth="2.5" fill="none" vectorEffect="non-scaling-stroke"/>
            <path d={ten<zero?"M8 6L232 44V48H8Z":"M8 44L232 6V48H8Z"} fill="currentColor" opacity=".10"/>
          </svg>
          <div className="flex justify-between gap-2 text-[11px] font-semibold text-muted-foreground" aria-hidden="true">
            <span>{pointsText(Math.min(zero,ten))} → <span className="whitespace-nowrap">{ten<zero?"10":"0"}/10</span></span><span>{pointsText(Math.max(zero,ten))} → <span className="whitespace-nowrap">{ten<zero?"0":"10"}/10</span></span>
          </div>
        </div>}
        {zero!==ten&&<p className="break-words text-xs text-muted-foreground">
          Ejemplo: <strong className="text-foreground">{pointsText(zero/2+ten/2)} {unit}</strong> ≈ <strong className="whitespace-nowrap text-foreground">5/10</strong>{mode==="both"?" en el dato":""}.
          {ten<zero?" Aquí menos puntúa mejor.":""}
        </p>}
        </>}
      </>}
      {salary&&<button type="button" className={compactButton} onClick={()=>update({
        scoreFunction:"curve",scorePoints:MARKET_ANCHORS.map(p=>({...p})),
      })}>Cargar propuesta</button>}
    </section>
    {mode==="both"&&<section className={sectionStyle} aria-label="Mezcla de dato y valoración">
      <h3 className="font-bold">3. Dato frente a valoración</h3>
      <SliderField label="Peso de mi valoración" value={personalShare} max={100} unit="%" onChange={personalWeight=>update({personalWeight})}/>
      <div className="flex h-2 overflow-hidden rounded-full bg-primary/25" aria-hidden="true">
        <div className="ml-auto bg-primary" style={{width:`${personalShare}%`}}/>
      </div>
      <div className="flex flex-wrap justify-between gap-1 text-xs font-bold">
        <span className="text-muted-foreground">Dato {pointsText(100-personalShare)} %</span>
        <span className="text-primary">Valoración {pointsText(personalShare)} %</span>
      </div>
    </section>}
  </div>;
}
