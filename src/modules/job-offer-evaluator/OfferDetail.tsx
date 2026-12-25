"use client";
import {useState} from "react";
import {ArrowLeftRight,Pencil,Trash2,AlertTriangle,List} from "lucide-react";
import {Editor,compactButton,primaryButton,Fold} from "./OfferLayout";
import {OfferDetailSummary} from "./OfferDetailSummary";
import {SalaryRecommendation} from "./OpportunitySummary";
import {ApplicationHistory} from "./OpportunityFields";
import {OfferDecisionGates} from "./DecisionComparisonCards";
import {PointsBreakdown} from "./PointsBreakdown";
import type {DecisionGateResult,DecisionGates} from "./decisionGates";
import {formatSalary,type SalaryModel,type ActivityDraft} from "./opportunity";
import {annualizeGrossSalary} from "./bonusAmount";
import type {Concept,EvaluationResult,JobOffer} from "./types";
import type {OfferFormSection} from "./OfferFormSections";

type DetailView="summary"|"points"|"gates"|"activity"|"salary";

export function OfferDetail({offer,reference,result,modality,gateResult,gates,model,formatValue,formatCurrency,blocked,onClose,onCompare,onEdit,onActivity,onCloseProcess,onDelete,onReferenceNeeded,onExampleReference}:{
  offer:JobOffer;reference?:JobOffer;result:EvaluationResult;modality:string;gateResult:DecisionGateResult;gates:DecisionGates;model:SalaryModel;
  formatValue:(concept:Concept,value:number|boolean|undefined)=>string;formatCurrency:(value:number)=>string;blocked:boolean;
  onClose:()=>void;onCompare:()=>void;onEdit:(section:OfferFormSection)=>void;onActivity:()=>void;onCloseProcess:(entry:ActivityDraft)=>string|undefined;onDelete:()=>void;onReferenceNeeded?:()=>void;onExampleReference?:()=>void;
}){
  const [view,setView]=useState<DetailView>("summary");
  const [confirmDelete,setConfirmDelete]=useState(false);
  const tabs: {id:DetailView;name:string}[]=[{id:"summary",name:"Resumen"},{id:"points",name:"Puntos"},...(!offer.isCurrent?[{id:"gates" as const,name:"Mínimos"},{id:"activity" as const,name:"Actividad"}]:[])];
  const buttonStyle="min-w-0 flex-1 gap-1 whitespace-nowrap px-1.5 sm:flex-none sm:px-3";
  const footerIcon="hidden shrink-0 min-[360px]:block";
  const close=()=>confirmDelete?setConfirmDelete(false):onClose();
  const referenceFixed=offer.isCurrent?annualizeGrossSalary(offer.values,model.concepts):null;
  return <Editor title={confirmDelete?"Eliminar oferta":offer.title} onClose={close} scrollKey={confirmDelete?"delete":view}
    navigation={!confirmDelete&&<nav aria-label="Secciones del detalle" className={`grid gap-1 rounded-lg bg-muted/75 p-0.5 ${offer.isCurrent?"grid-cols-2":"grid-cols-4"}`}>
      {tabs.map(tab=><button type="button" key={tab.id} aria-pressed={view===tab.id||(view==="salary"&&tab.id==="summary")} onClick={()=>setView(tab.id)} className="flex min-h-10 min-w-0 items-center justify-center rounded-md px-0.5 text-xs font-bold leading-tight text-muted-foreground hover:bg-card/70 aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-2xs">{tab.name}</button>)}
    </nav>}
    footer={confirmDelete?<><button autoFocus type="button" className={compactButton+" flex-1"} onClick={()=>setConfirmDelete(false)}>Cancelar</button>
      <button type="button" className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3 text-xs font-black text-white hover:bg-rose-800 disabled:opacity-50" disabled={blocked||offer.isCurrent} onClick={onDelete}><Trash2 size={15}/> Eliminar oferta</button></>:<>
      {!offer.isCurrent&&<button type="button" className={compactButton+" "+buttonStyle+" border-rose-500/25 bg-rose-500/5 text-rose-700 hover:bg-rose-500/10 dark:text-rose-400"} disabled={blocked} onClick={()=>setConfirmDelete(true)} aria-label="Eliminar oferta"><Trash2 size={15} className={footerIcon} aria-hidden="true"/> Eliminar</button>}
      <button type="button" className={compactButton+" "+buttonStyle} disabled={blocked} onClick={()=>onEdit(view==="activity"?"application":view==="points"||view==="gates"?"evaluation":"position")} aria-label="Editar oferta"><Pencil size={15} className={footerIcon} aria-hidden="true"/> Editar</button>
      <button type="button" className={primaryButton+" "+buttonStyle} onClick={onCompare} aria-label="Comparar este puesto"><ArrowLeftRight size={15} className={footerIcon} aria-hidden="true"/> Comparar</button>
    </>}>
    {confirmDelete?<div className="flex min-h-full flex-col items-center justify-center gap-3 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-700 dark:text-rose-400"><AlertTriangle size={25} aria-hidden="true"/></span>
      <div className="space-y-1"><h3 className="text-base font-black">¿Eliminar esta oferta?</h3><p className="break-words text-sm font-bold">{offer.title}</p><p className="break-words text-xs text-muted-foreground">{offer.company}</p></div>
      <p className="max-w-sm text-sm text-muted-foreground">Se eliminarán sus condiciones, valoraciones e historial de candidatura. No se puede deshacer.</p>
    </div>:view==="summary"?<div className="space-y-2">
      <OfferDetailSummary offer={offer} result={result} modality={modality} gates={gateResult}/>
      {!offer.isCurrent&&<SalaryRecommendation offer={offer} reference={reference} model={model} gates={gates} onShowCalculation={()=>setView("salary")}/>}
      {offer.isCurrent&&<section aria-label="Salario de referencia" className="space-y-1 rounded-xl border border-primary/25 bg-primary/5 p-2.5">
        <h3 className="text-xs font-black">Salario de referencia</h3>
        <strong className="block text-lg font-black text-primary">{referenceFixed===null?"Sin salario fijo":formatSalary(referenceFixed)+" brutos/año"}</strong>
        <p className="text-[11px] leading-snug text-muted-foreground">En el resumen de cada nueva oferta verás cuánto necesitas ganar para superar la puntuación de este puesto.</p>
        {referenceFixed===null&&!blocked&&<button type="button" className={primaryButton} onClick={()=>onEdit("evaluation")}>Completar salario actual</button>}
      </section>}
      {offer.notes&&<Fold quiet label="Notas"><p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{offer.notes}</p></Fold>}
    </div>:view==="salary"?<div className="space-y-2">
      <button type="button" onClick={()=>setView("summary")} className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-primary"><List size={15} aria-hidden="true"/> Volver al resumen</button>
      <SalaryRecommendation offer={offer} reference={reference} model={model} gates={gates} dense onReferenceNeeded={blocked?undefined:onReferenceNeeded} onExampleReference={blocked?undefined:onExampleReference}/>
    </div>:view==="points"?<PointsBreakdown result={result} offer={offer} concepts={model.concepts} fuel={model.fuel} mealSaving={model.mealSaving} formatValue={formatValue} formatCurrency={formatCurrency}/>
      :view==="gates"?<OfferDecisionGates result={gateResult}/>
      :<ApplicationHistory offer={offer} onEdit={blocked?undefined:onActivity} onCloseProcess={blocked?undefined:onCloseProcess}/>}
  </Editor>;
}
