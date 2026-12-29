"use client";
import {useState} from "react";
import {ArrowLeftRight,Pencil,Trash2,AlertTriangle,ChevronRight} from "lucide-react";
import {Editor,compactButton,primaryButton} from "./OfferLayout";
import {DetailPath} from "./DetailPath";
import {DetailNote} from "./DetailPages";
import {activeFixedSalaryRange} from "./fixedSalaryRange";
import {OfferDetailSummary} from "./OfferDetailSummary";
import {SalaryRecommendation} from "./OpportunitySummary";
import {ApplicationHistory} from "./OpportunityFields";
import {OfferDecisionGates} from "./DecisionComparisonCards";
import {PointsBreakdown,pointsRoot,type PointsLocation} from "./PointsBreakdown";
import type {DecisionGateResult,DecisionGates} from "./decisionGates";
import type {SalaryModel,ActivityDraft} from "./opportunity";
import type {Concept,EvaluationResult,JobOffer} from "./types";
import type {OfferFormSection} from "./OfferFormSections";

type DetailView="summary"|"points"|"gates"|"activity"|"salary"|"notes";

export function OfferDetail({offer,reference,result,modality,gateResult,gates,model,formatValue,formatCurrency,blocked,onClose,onCompare,onEdit,onActivity,onCloseProcess,onDelete,onReferenceNeeded,onExampleReference}:{
  offer:JobOffer;reference?:JobOffer;result:EvaluationResult;modality:string;gateResult:DecisionGateResult;gates:DecisionGates;model:SalaryModel;
  formatValue:(concept:Concept,value:number|boolean|undefined)=>string;formatCurrency:(value:number)=>string;blocked:boolean;
  onClose:()=>void;onCompare:()=>void;onEdit:(section:OfferFormSection)=>void;onActivity:()=>void;onCloseProcess:(entry:ActivityDraft)=>string|undefined;onDelete:()=>void;onReferenceNeeded?:()=>void;onExampleReference?:()=>void;
}){
  const [view,setView]=useState<DetailView>("summary");
  const [confirmDelete,setConfirmDelete]=useState(false);
  const [pointsLocation,setPointsLocation]=useState<PointsLocation>(pointsRoot);
  const openTab=(id:DetailView)=>{if(id==="points")setPointsLocation(pointsRoot);setView(id);};
  const tabs: {id:DetailView;name:string}[]=[{id:"summary",name:"Resumen"},{id:"points",name:"Puntos"},...(!offer.isCurrent?[{id:"gates" as const,name:"Mínimos"},{id:"activity" as const,name:"Actividad"}]:[])];
  const buttonStyle="min-w-0 flex-1 gap-1 whitespace-nowrap px-1.5 sm:flex-none sm:px-3";
  const footerIcon="hidden shrink-0 min-[360px]:block";
  const close=()=>confirmDelete?setConfirmDelete(false):onClose();
  return <Editor detail title={confirmDelete?"Eliminar oferta":offer.title} onClose={close} scrollKey={confirmDelete?"delete":view==="points"?JSON.stringify([view,pointsLocation.groupId,pointsLocation.criterionId]):view}
    navigation={!confirmDelete&&<nav aria-label="Secciones del detalle" className={`grid gap-1 rounded-lg bg-muted/75 p-0.5 ${offer.isCurrent?"grid-cols-2":"grid-cols-4"}`}>
      {tabs.map(tab=><button type="button" key={tab.id} aria-label={(view==="salary"||view==="notes")&&tab.id==="summary"?"Volver al resumen":undefined} aria-pressed={view===tab.id||(view==="salary"||view==="notes")&&tab.id==="summary"} onClick={()=>openTab(tab.id)} className="flex min-h-10 min-w-0 items-center justify-center rounded-md px-0.5 text-xs font-bold leading-tight text-muted-foreground hover:bg-card/70 aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-2xs">{tab.name}</button>)}
    </nav>}
    footer={confirmDelete?<><button autoFocus type="button" className={compactButton+" flex-1"} onClick={()=>setConfirmDelete(false)}>Cancelar</button>
      <button type="button" className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3 text-xs font-black text-white hover:bg-rose-800 disabled:opacity-50" disabled={blocked||offer.isCurrent} onClick={onDelete}><Trash2 size={15}/> Eliminar oferta</button></>:<>
      {!offer.isCurrent&&<button type="button" className={compactButton+" "+buttonStyle+" border-rose-500/25 bg-rose-500/5 text-rose-700 hover:bg-rose-500/10 dark:text-rose-400"} disabled={blocked} onClick={()=>setConfirmDelete(true)} aria-label="Eliminar oferta"><Trash2 size={15} className={footerIcon} aria-hidden="true"/> Eliminar</button>}
      <button type="button" className={compactButton+" "+buttonStyle} disabled={blocked} onClick={()=>onEdit(view==="activity"?"application":view==="points"||view==="gates"||view==="salary"?"evaluation":"position")} aria-label="Editar oferta"><Pencil size={15} className={footerIcon} aria-hidden="true"/> Editar</button>
      <button type="button" className={primaryButton+" "+buttonStyle} onClick={onCompare} aria-label="Comparar este puesto"><ArrowLeftRight size={15} className={footerIcon} aria-hidden="true"/> Comparar</button>
    </>}>
    {confirmDelete?<div className="flex min-h-full flex-col items-center justify-center gap-3 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-700 dark:text-rose-400"><AlertTriangle size={25} aria-hidden="true"/></span>
      <div className="space-y-1"><h3 className="text-base font-black">¿Eliminar esta oferta?</h3><p className="break-words text-sm font-bold">{offer.title}</p><p className="break-words text-xs text-muted-foreground">{offer.company}</p></div>
      <p className="max-w-sm text-sm text-muted-foreground">Se eliminarán sus condiciones, valoraciones e historial de candidatura. No se puede deshacer.</p>
    </div>:view==="summary"?<div className="space-y-2.5 max-[360px]:space-y-1.5">
      <OfferDetailSummary offer={offer} result={result} modality={modality} gates={gateResult} salaryRange={activeFixedSalaryRange(offer,model.concepts)}/>
      {!offer.isCurrent&&<SalaryRecommendation offer={offer} reference={reference} model={model} gates={gates} onShowCalculation={()=>setView("salary")}/>}
      {offer.notes&&<button type="button" className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground hover:bg-muted/50" onClick={()=>setView("notes")}>Notas <ChevronRight size={15} aria-hidden="true"/></button>}
    </div>:view==="notes"?<section aria-label="Notas de la oferta" className="space-y-2"><DetailPath items={[{label:"Resumen",onSelect:()=>setView("summary")},{label:"Notas"}]}/><DetailNote text={offer.notes??""}/></section>:view==="salary"?<div className="space-y-2">
      <SalaryRecommendation offer={offer} reference={reference} model={model} gates={gates} dense onBack={()=>setView("summary")} onReferenceNeeded={blocked?undefined:onReferenceNeeded} onExampleReference={blocked?undefined:onExampleReference}/>
    </div>:view==="points"?<PointsBreakdown location={pointsLocation} onNavigate={setPointsLocation} result={result} offer={offer} concepts={model.concepts} fuel={model.fuel} mealSaving={model.mealSaving} formatValue={formatValue} formatCurrency={formatCurrency}/>
      :view==="gates"?<OfferDecisionGates result={gateResult}/>
      :<ApplicationHistory offer={offer} onEdit={blocked?undefined:onActivity} onCloseProcess={blocked?undefined:onCloseProcess}/>}
  </Editor>;
}
