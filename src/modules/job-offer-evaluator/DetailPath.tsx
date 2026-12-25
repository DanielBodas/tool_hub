"use client";
import {Fragment} from "react";
import {ChevronRight} from "lucide-react";

type PathItem={label:string;onSelect?:()=>void};

/** A light, touch-friendly breadcrumb. Only the ancestors are interactive. */
export function DetailPath({items,label="Ruta del detalle",compact=false}:{items:PathItem[];label?:string;compact?:boolean}){
  return <nav aria-label={label} className={`flex min-w-0 items-center gap-x-1 gap-y-0 leading-tight ${compact?"shrink-0 flex-nowrap whitespace-nowrap text-[11px] sm:text-xs":"flex-wrap text-xs sm:text-sm"}`}>
    {items.map((item,index)=><Fragment key={index}>
      {index>0&&<ChevronRight size={13} aria-hidden="true" className="shrink-0 text-muted-foreground/65"/>}
      {item.onSelect?<button type="button" aria-label={`Volver a ${item.label}`} onClick={item.onSelect} className="inline-flex min-h-9 min-w-0 items-center rounded-sm text-left font-semibold text-primary underline decoration-primary/30 underline-offset-4 [overflow-wrap:anywhere] hover:decoration-primary focus-visible:outline-2 focus-visible:outline-primary">{item.label}</button>:
        <span aria-current="location" className="min-w-0 py-2 font-bold text-foreground [overflow-wrap:anywhere]">{item.label}</span>}
    </Fragment>)}
  </nav>;
}
