"use client";
import {useId} from "react";
import {RotateCcw} from "lucide-react";
import {pointsText} from "./PointsBreakdown";

export function RatingScale({label,accessibleLabel,value,onChange,anchors}:{
  label:string;accessibleLabel:string;value:number|undefined;onChange:(value:number|undefined)=>void;
  anchors?:readonly {score:number;label:string}[];
}){
  const id=useId();
  const valid=typeof value==="number"&&Number.isFinite(value);
  const position=valid?Math.max(0,Math.min(10,value)):5;
  const fill=valid?position*10:0;
  return <div className="min-w-0 rounded-lg border border-border/70 bg-muted/35 px-2.5 py-2">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
      <label htmlFor={id} className="min-w-0 flex-1 basis-32 break-words text-xs font-bold">{label}</label>
      <span className="ml-auto flex shrink-0 items-center gap-1">
        <output htmlFor={id} className="shrink-0 whitespace-nowrap rounded-md bg-primary/10 px-2 py-1 text-sm font-bold tabular-nums text-primary">
          {valid?`${pointsText(value)}/10`:"Sin nota"}
        </output>
        <button type="button" aria-label={`Borrar ${accessibleLabel.toLocaleLowerCase("es")}`} title="Dejar sin nota"
          disabled={!valid} className="flex min-h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-40"
          onClick={()=>onChange(undefined)}><RotateCcw size={15} aria-hidden="true"/></button>
      </span>
    </div>
    <div className="relative -mt-1 flex min-h-11 items-center">
      <div className="pointer-events-none absolute inset-x-0 h-2 rounded-full bg-muted-foreground/15" aria-hidden="true">
        <div className="h-full rounded-full bg-primary motion-safe:transition-[width]" style={{width:`${fill}%`}} />
      </div>
      <input id={id} aria-label={accessibleLabel} type="range" min={0} max={10} step={1} value={position}
        aria-valuetext={valid?`${pointsText(value)} de 10`:"Sin nota. Desliza para elegir."}
        onChange={e=>onChange(e.target.valueAsNumber)}
        onPointerUp={e=>{if(!valid)onChange(e.currentTarget.valueAsNumber);}}
        onKeyDown={e=>{if(!valid&&(e.key==="Enter"||e.key===" ")){e.preventDefault();onChange(e.currentTarget.valueAsNumber);}}}
        className={`relative m-0 h-11 w-full cursor-pointer appearance-none rounded-md bg-transparent focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 ${valid?"[&::-webkit-slider-thumb]:bg-primary [&::-moz-range-thumb]:bg-primary":"[&::-webkit-slider-thumb]:bg-muted-foreground [&::-moz-range-thumb]:bg-muted-foreground"}`}/>
    </div>
    {anchors?<ul className="grid grid-cols-3 gap-1 text-center text-[11px] leading-tight">
      {anchors.map(({score,label})=><li key={score} className="min-w-0 rounded-md bg-background px-1 py-1.5 [overflow-wrap:anywhere]"><strong className="block text-primary">{score}</strong>{label}</li>)}
    </ul>:<div className="-mt-1 flex justify-between text-[11px] font-semibold tabular-nums text-muted-foreground" aria-hidden="true">
      <span>0</span><span>5</span><span>10</span>
    </div>}
  </div>;
}
