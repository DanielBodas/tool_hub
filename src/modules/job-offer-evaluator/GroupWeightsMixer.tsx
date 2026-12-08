"use client";

import {useRef,useState} from "react";
import {LockKeyhole,LockKeyholeOpen,SlidersHorizontal} from "lucide-react";
import {compactButton,Editor,primaryButton} from "./OfferLayout";
import {SegmentStrip, groupTone} from "./VisualControls";
import {pointsText} from "./PointsBreakdown";
import {templateWeights} from "./initialData";
import {BUDGET,moveSlider,parseWeightUnits,sliderBounds,startMix,type MixerRow} from "./groupWeightMixer";
import type {Concept,ConceptGroup} from "./types";

export function GroupWeightsMixer({groups,concepts,onClose,onSave}:{
  groups:ConceptGroup[]; concepts:Concept[]; onClose:()=>void; onSave:(groups:ConceptGroup[])=>void;
}) {
  const limits=templateWeights(concepts,groups);
  const eligible=limits.filter(w=>w.innerTotal>0);
  const inactive=limits.filter(w=>w.innerTotal===0);
  const [mix,setMix]=useState(()=>startMix(eligible.map(({group,baseMax})=>({
    id:group.id,share:baseMax,locked:group.weightLocked===true,
  }))));
  const [draft,setDraft]=useState<{id:string;text:string;reveal:boolean}|null>(null);
  const typed=draft?parseWeightUnits(draft.text):null;
  const bounds=draft?sliderBounds(mix,draft.id):null;
  const valid=draft&&bounds&&typed!==null&&typed>=bounds.min&&typed<=bounds.max;
  const displayed=valid?moveSlider(mix,draft.id,typed):mix;
  const commitDraft=()=>{
    if(!draft)return;
    if(!valid){setDraft({...draft,reveal:true});return;}
    setMix(displayed);
    setDraft(null);
  };
  // Reuse the initial proportions during one slider interaction so dragging to
  // an extreme and back doesn't lose the original ratio of unlocked weights.
  const baseline=useRef<{id:string; rows:MixerRow[]} | null>(null);
  const adjust=(id:string,value:number)=>{
    if(!baseline.current||baseline.current.id!==id) baseline.current={id,rows:displayed};
    setMix(moveSlider(baseline.current.rows,id,value));
    setDraft(null);
  };
  const apply=()=>{
    if(draft&&!valid){commitDraft();return;}
    const byId=new Map(displayed.map(r=>[r.id,r]));
    onSave(groups.map(group=>{
      const row=byId.get(group.id);
      return row?{...group,weight:row.units/100,weightLocked:row.locked}:group;
    }));
  };

  return <Editor title="Pesos de grupos" onClose={onClose} footer={<>
    <button type="button" className={compactButton+" flex-1 sm:flex-none"} onClick={onClose}>Cancelar</button>
    <button type="button" className={primaryButton+" flex-1 sm:flex-none disabled:opacity-50"} onClick={apply} disabled={!mix.length}>Guardar pesos</button>
  </>}>
    <div className="sticky -top-3 z-10 rounded-xl border border-primary/20 bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-bold"><SlidersHorizontal aria-hidden="true" size={16}/> Reparto de la nota base</h3>
        <span className="shrink-0 rounded-lg bg-primary/10 px-2 py-1 font-bold tabular-nums text-primary">
          {pointsText(displayed.reduce((sum,r)=>sum+r.units,0)/100)} %
        </span>
      </div>
      <div className="mt-2"><SegmentStrip label="Reparto de pesos en directo" parts={limits.map(w=>({
        name:w.group.name,value:(displayed.find(r=>r.id===w.group.id)?.units??0)/100,
      }))}/></div>
    </div>
    {mix.some(r=>sliderBounds(mix,r.id).min!==sliderBounds(mix,r.id).max)&&<p className="px-1 text-xs text-muted-foreground">Desliza la barra o toca el porcentaje para escribirlo.</p>}

    {mix.length===0&&<p className="py-2 text-sm text-muted-foreground">Añade un concepto con peso a la nota base para empezar.</p>}
    {mix.length>0&&eligible.every(w=>w.baseMax===0)&&<p className="rounded-lg bg-muted/50 p-2 text-xs">No había un reparto activo. La propuesta inicial reparte el peso a partes iguales.</p>}
    {mix.length>0&&mix.filter(r=>!r.locked).length<2&&<p className="rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground">
      {mix.length===1?"Con un solo grupo en la nota base, le corresponde el 100 %.":"Deja al menos dos grupos sin candado para poder repartir el peso."}
    </p>}
    <ul className="divide-y divide-border/70 rounded-xl border border-border bg-muted/25 px-3">
      {eligible.map(({group},i)=>{
        const row=displayed[i];
        const {min,max}=sliderBounds(displayed,row.id);
        const labelId="group-weight-"+i;
        const color=groupTone(limits.findIndex(w=>w.group.id===row.id));
        const percent=pointsText(row.units/100);
        const currentDraft=draft?.id===row.id?draft:null;
        const invalid=!!currentDraft?.reveal&&!valid;
        return <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={labelId+"-slider"} className="flex min-w-0 items-center gap-1.5 font-bold"><i className={`size-2 shrink-0 rounded-sm ${color}`} aria-hidden="true"/><span className="min-w-0 [overflow-wrap:anywhere]">{group.name}</span></label>
              <div className="relative w-[5.25rem] shrink-0">
                <input type="text" inputMode="decimal" autoComplete="off" disabled={min===max}
                  aria-label={`Porcentaje exacto de ${group.name}`} aria-invalid={invalid} aria-describedby={invalid?labelId+"-error":undefined}
                  className="block min-h-11 w-full rounded-lg border border-border bg-background pl-1 pr-6 text-right font-black tabular-nums text-primary focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary/50 aria-invalid:border-rose-500 disabled:bg-muted/50 disabled:text-muted-foreground"
                  value={currentDraft?.text??percent}
                  onChange={e=>{baseline.current=null;setDraft({id:row.id,text:e.target.value,reveal:false});}}
                  onBlur={()=>{if(currentDraft)commitDraft();}}
                  onKeyDown={e=>{
                    if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}
                    if(e.key==="Escape"&&currentDraft){e.preventDefault();setDraft(null);}
                  }}/>
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs font-bold text-muted-foreground">%</span>
              </div>
            </div>
            <input id={labelId+"-slider"} type="range" min={0} max={BUDGET} value={row.units} step={1} disabled={min===max}
              aria-label={`Peso de ${group.name}`} aria-valuetext={`${percent} por ciento${row.locked?", bloqueado":min!==max&&max<BUDGET?`, máximo ${pointsText(max/100)} por ciento`:""}`}
              className="block h-8 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-45 [&]:min-h-8"
              onPointerDown={()=>{baseline.current={id:row.id,rows:displayed};}}
              onBlur={()=>{baseline.current=null;}}
              onKeyDown={e=>{
                const delta=e.key==="ArrowRight"||e.key==="ArrowUp"?100:e.key==="ArrowLeft"||e.key==="ArrowDown"?-100:0;
                if(delta){e.preventDefault();adjust(row.id,row.units+delta);}
              }}
              onChange={e=>adjust(row.id,Number(e.target.value))}/>
            {invalid&&<p id={labelId+"-error"} role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
              Introduce de {pointsText(min/100)} a {pointsText(max/100)} %, con hasta dos decimales.
            </p>}
          </div>
          <button type="button" aria-label={`Bloquear ${group.name}`} aria-pressed={row.locked} title={row.locked?"Desbloquear peso":"Bloquear peso"}
            className={compactButton+" w-11 px-0 aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary"}
            onClick={()=>{baseline.current=null;setMix(displayed.map(r=>r.id===row.id?{...r,locked:!r.locked}:r));setDraft(null);}}>
            {row.locked?<LockKeyhole aria-hidden="true" size={17}/>:<LockKeyholeOpen aria-hidden="true" size={17}/>}
          </button>
        </li>;
      })}
    </ul>
    {inactive.length>0&&<div className="space-y-1 px-1 text-xs text-muted-foreground">
      <p className="font-bold">Fuera del reparto</p>
      {inactive.map(({group})=><p key={group.id} className="flex gap-2"><span className="min-w-0 flex-1 break-words">{group.name}</span><span className="shrink-0">Sin conceptos con peso base</span></p>)}
    </div>}
  </Editor>;
}
