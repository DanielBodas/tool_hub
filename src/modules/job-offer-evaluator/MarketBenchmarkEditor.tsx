"use client";

import {useState} from "react";
import {pointsText} from "./PointsBreakdown";
import {CurveFields} from "./CurveFields";
import {Editor,Fold,compactButton,primaryButton} from "./OfferLayout";
import {MARKET_ANCHORS,marketCompatible,validMarketCurve} from "./marketBenchmark";
import type {Concept,ScorePoint} from "./types";

export function MarketBenchmarkEditor({salary,onClose,onApply}:{
  salary?:Concept;onClose:()=>void;onApply:(points:ScorePoint[])=>void;
}){
  const current=salary?.scoreFunction==="curve"?salary.scorePoints?.slice().sort((a,b)=>a.value-b.value):undefined;
  const [points,setPoints]=useState<ScorePoint[]>(()=> (validMarketCurve(current)?current:MARKET_ANCHORS).map(p=>({...p})));
  const [showError,setShowError]=useState(false);
  const canApply=marketCompatible(salary);
  return <Editor title="Baremo salarial" onClose={onClose} footer={<>
    <button type="button" className={compactButton+" flex-1 sm:flex-none"} onClick={onClose}>Cerrar</button>
    <button type="button" className={primaryButton+" flex-1 sm:flex-none"} disabled={!canApply} onClick={()=>{
      if(!validMarketCurve(points)){setShowError(true);return;}
      onApply(points);
    }}>Aplicar curva</button>
  </>}>
    <div className="rounded-xl border border-border bg-card px-3 py-2">
      <div className="flex justify-between gap-2 text-xs font-bold"><span>Fijo bruto al año</span><span>Nota</span></div>
      {validMarketCurve(points)&&<ul aria-label="Puntos de la curva" className="mt-1 divide-y divide-border/70 tabular-nums">
        {points.map(point=><li key={point.value} className="flex justify-between gap-2 py-1.5 text-sm">
          <span>{pointsText(point.value)} €</span><strong className="text-primary">{pointsText(point.score)}/10</strong>
        </li>)}
      </ul>}
    </div>
    <Fold label="Editar puntos">
      <CurveFields points={points} kind="curve" telework={false} unit="€/año" onChange={next=>{setShowError(false);setPoints(next);}}/>
      <button type="button" className={compactButton+" mt-2"} onClick={()=>{setShowError(false);setPoints(MARKET_ANCHORS.map(p=>({...p})));}}>Cargar propuesta</button>
    </Fold>
    {showError&&<p role="alert" className="text-xs font-bold text-rose-700 dark:text-rose-400">Usa importes distintos y en orden ascendente. La nota no puede bajar al subir el fijo.</p>}
    {!canApply&&<p role="status" className="text-xs text-muted-foreground">Necesita un criterio de salario fijo en €/año, como dato objetivo y no como extra.</p>}
  </Editor>;
}
