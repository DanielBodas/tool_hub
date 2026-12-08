"use client";

import {Plus,Trash2} from "lucide-react";
import {compactButton,Fold} from "./OfferLayout";
import {pointsText} from "./PointsBreakdown";
import {HYBRID_EXAMPLE,MAX_SCORE_POINTS,validScorePoints} from "./scoreCurves";
import type {ScorePoint} from "./types";

export function CurveFields({points,kind,telework,unit,onChange,collapsePoints=false}:{
  points:ScorePoint[];kind:"curve"|"steps";telework:boolean;unit:string;onChange:(points:ScorePoint[])=>void;collapsePoints?:boolean;
}){
  const valid=validScorePoints(points,...(telework?[0,5] as const:[] as const));
  const sorted=valid?[...points].sort((a,b)=>a.value-b.value):[];
  const low=sorted[0]?.value??0,high=sorted.at(-1)?.value??5;
  const xy=sorted.map(p=>({x:4+(p.value-low)/(high-low)*232,y:45-p.score*4}));
  const path=xy.map(({x,y},i)=>i===0?`M${x} ${y}`:kind==="steps"?`H${x}V${y}`:`L${x} ${y}`).join(" ");
  const add=()=>{
    if(!valid)return;
    const gaps=sorted.slice(1).map((right,i)=>({left:sorted[i].value,right:right.value})).sort((a,b)=>(b.right-b.left)-(a.right-a.left));
    const {left,right}=gaps[0];
    const value=left+(right-left)/2;
    if(value>left&&value<right)onChange([...points,{value,score:5}]);
  };
  const cell="w-full min-w-0 rounded-lg border border-border bg-background px-2 font-semibold tabular-nums text-foreground";
  const editor=<div className="space-y-2">
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5">
      <span className="text-xs font-bold">{unit}</span><span className="text-xs font-bold">Nota / 10</span><span aria-hidden="true"/>
      {points.map((point,i)=><div className="contents" key={i}>
        {(["value","score"] as const).map(field=><input key={field}
          aria-label={field==="value"?`Dato del punto ${i+1}`:`Nota del punto ${i+1}`} className={cell}
          type="number" inputMode="decimal" step="any"
          min={field==="score"||telework?0:undefined} max={field==="score"?10:telework?5:undefined}
          value={Number.isFinite(point[field])?point[field]:""}
          onChange={e=>{
            const n=e.currentTarget.valueAsNumber;
            onChange(points.map((p,j)=>j===i?{...p,[field]:n}:p));
          }}/>)}
        <button type="button" aria-label={`Quitar punto ${i+1}`} disabled={points.length<=2}
          className={compactButton+" w-11 px-0"} onClick={()=>onChange(points.filter((_,j)=>j!==i))}><Trash2 size={15} aria-hidden="true"/></button>
      </div>)}
    </div>
    <button type="button" className={compactButton+" gap-1"} onClick={add} disabled={!valid||points.length>=MAX_SCORE_POINTS}><Plus size={14} aria-hidden="true"/> Añadir punto</button>
  </div>;
  return <div className="space-y-2">
    {telework&&<button type="button" className={compactButton+" w-full"} onClick={()=>onChange(HYBRID_EXAMPLE.map(p=>({...p})))}>Ejemplo: 3 días es mi ideal</button>}
    {valid&&<div className="space-y-1 rounded-xl border border-border bg-card p-2.5" role="img"
      aria-label={sorted.map(p=>`${pointsText(p.value)} ${unit}: ${pointsText(p.score)} de 10`).join("; ")}>
      <svg aria-hidden="true" className="block h-16 w-full text-primary" viewBox="0 0 240 50" preserveAspectRatio="none">
        <path d="M4 5H236M4 25H236M4 45H236" stroke="currentColor" strokeOpacity=".16" fill="none" vectorEffect="non-scaling-stroke"/>
        <path d={path} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke"/>
      </svg>
      <div className="flex justify-between gap-2 text-[11px] font-semibold text-muted-foreground" aria-hidden="true"><span>{pointsText(low)} {unit}</span><span>{pointsText(high)} {unit}</span></div>
    </div>}
    {collapsePoints?<Fold quiet label="Editar puntos">{editor}</Fold>:editor}
    <p className="text-xs text-muted-foreground">{kind==="steps"?"Mantiene la nota hasta llegar al siguiente umbral.":"Calcula la nota entre dos puntos vecinos."} Fuera de los extremos, mantiene la nota del punto más cercano.</p>
  </div>;
}
