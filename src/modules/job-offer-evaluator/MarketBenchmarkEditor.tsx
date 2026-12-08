"use client";

import {useState} from "react";
import {ArrowUpRight, ChartNoAxesCombined, Info} from "lucide-react";
import {CurveFields} from "./CurveFields";
import {Editor,Fold,compactButton,primaryButton} from "./OfferLayout";
import {MARKET_ANCHORS,MARKET_DATE,MARKET_SOURCES,marketCompatible,validMarketCurve} from "./marketBenchmark";
import type {Concept,ScorePoint} from "./types";

export function MarketBenchmarkEditor({salary,onClose,onApply}:{
  salary?:Concept;onClose:()=>void;onApply:(points:ScorePoint[])=>void;
}){
  const current=salary?.scoreFunction==="curve"?salary.scorePoints?.slice().sort((a,b)=>a.value-b.value):undefined;
  const [points,setPoints]=useState<ScorePoint[]>(()=>MARKET_ANCHORS.map(p=>({...p})));
  const [showError,setShowError]=useState(false);
  const canApply=marketCompatible(salary);
  return <Editor title="Baremo salarial" onClose={onClose} footer={<>
    <button type="button" className={compactButton+" flex-1 sm:flex-none"} onClick={onClose}>Cerrar</button>
    <button type="button" className={primaryButton+" flex-1 sm:flex-none"} disabled={!canApply} onClick={()=>{
      if(!validMarketCurve(points)){setShowError(true);return;}
      onApply(points);
    }}>Aplicar curva</button>
  </>}>
    <p className="flex items-start gap-2 rounded-xl bg-primary/5 p-2.5 text-xs">
      <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-primary"/>
      <span>El mismo baremo para todos los puestos. Solo puntúa el <strong>fijo bruto anual</strong>; bonus, acciones y mínimos para cambiar van aparte.</span>
    </p>
    <div className="rounded-xl border border-border bg-card p-2.5">
      <h3 className="mb-1 flex items-center gap-1.5 text-sm font-bold"><ChartNoAxesCombined size={16} aria-hidden="true" className="text-primary"/> Puntos de referencia</h3>
      <p className="mb-2 text-xs text-muted-foreground">Curva propuesta para producto técnico. Los importes intermedios se calculan entre dos puntos.</p>
      <CurveFields points={points} kind="curve" telework={false} unit="€/año" onChange={next=>{setShowError(false);setPoints(next);}}/>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" className={compactButton} onClick={()=>{setShowError(false);setPoints(MARKET_ANCHORS.map(p=>({...p})));}}>Cargar propuesta</button>
        {current&&validMarketCurve(current)&&<button type="button" className={compactButton} onClick={()=>{setShowError(false);setPoints(current.map(p=>({...p})));}}>Cargar mi curva actual</button>}
      </div>
      {showError&&<p role="alert" className="mt-2 text-xs font-bold text-rose-700 dark:text-rose-400">Ordena los importes de menor a mayor, sin repetirlos. La nota no puede bajar al subir el fijo.</p>}
      {!canApply&&<p role="status" className="mt-2 text-xs text-muted-foreground">Para aplicar la curva, usa «Salario bruto fijo anual» como dato objetivo, en €/año y no como extra.</p>}
    </div>
    <Fold label="Ofertas y encuesta de referencia" meta={MARKET_DATE}>
      <ul className="divide-y divide-border/70 rounded-lg border border-border/70 bg-card">
        {MARKET_SOURCES.map(source=><li key={source.name}>
          <a href={source.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1.5 px-2.5 py-2 text-xs hover:bg-muted/50">
            <span className="min-w-0 flex-1"><strong className="block">{source.name}</strong><span className="text-muted-foreground">{source.amount}</span></span>
            <ArrowUpRight size={14} className="shrink-0 text-primary" aria-hidden="true"/>
          </a>
        </li>)}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Son referencias, no un percentil ni una oferta garantizada. Las cifras internacionales no se extrapolan a Madrid.</p>
    </Fold>
    <Fold label="Qué hace top a un puesto">
      <ul className="space-y-2 text-xs">
        <li><strong>Autonomía:</strong> 5 si decides prioridades dentro de un alcance dado; 10 si defines la estrategia y respondes de los resultados.</li>
        <li><strong>Equipo:</strong> coordinar no es tener personas a cargo. Distingue equipo directo confirmado de una futura promesa.</li>
        <li><strong>Crecimiento:</strong> 5 si IA o datos son parte del trabajo; 10 si lideras un producto en uso y puedes medir adopción, calidad o impacto.</li>
        <li><strong>Conciliación:</strong> compara horas reales de trayecto y flexibilidad habitual, no solo el número de días remotos anunciado.</li>
      </ul>
    </Fold>
  </Editor>;
}
