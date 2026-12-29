"use client";
import { useWorkspace } from "@/components/WorkspaceProvider";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { ToolOpening } from "@/components/ToolOpening";
import { NumberStepper, SegmentStrip, YesNo, groupTone } from "./VisualControls";
import {OfferFormGroup,OfferFormNavigation,OfferFormProgress,type OfferFormSection} from "./OfferFormSections";
import { OfferDetail } from "./OfferDetail";
import { ActivityMarker, OpportunityFields } from "./OpportunityFields";
import { ProvisionalScore, StagePill } from "./OpportunitySummary";
import { isClosedApplication, scoreBounds, opportunityDraft, applicationFromDraft, allApplicationEvents, applicationStageLabel, latestApplicationEvent, draftStatus, activityDraft, withPreviewExamples, PREVIEW_CANDIDATE_ID, PREVIEW_REFERENCE_ID, type ActivityDraft } from "./opportunity";
import {isWorkHoursPerDay,workCalendar} from "./workCalendar";
import {ALIGNMENT_ID,TRAINING_ID,isTrainingAccess} from "./developmentRubric";
import {TEAM_CLIMATE,climateAnchors,climateObservation} from "./teamClimate";
import { OfferComparison } from "./OfferComparison";
import { pendingScoreText } from "./PendingScore";
import { DecisionExampleBanner, DecisionProfileControls } from "./DecisionPreviewControls";
import { createDecisionPreset, createDecisionDemoOffers } from "./decisionPreset";
import { exampleKey, readDecisionExample, type DecisionWorkspace } from "./decisionPreview";
import { CareerEvidenceField } from "./CareerEvidenceField";
import { careerLevels } from "./careerRubric";
import {marketCompatible,validMarketCurve} from "./marketBenchmark";
import { DecisionGatesEditor } from "./DecisionGatesEditor";
import { DIRECT_REPORTS_CONFIRMED, EMPTY_DECISION_GATES, evaluateDecisionGates, initializeConceptGates, markedGateIds, toggleConceptGate, type DecisionGates } from "./decisionGates";
import { comparisonFuel } from "./decisionComparison";
import { validScorePoints } from "./scoreCurves";
import { RatingScale } from "./RatingScale";
import { WorkCalendarFields, WorkPatternFields } from "./WorkPatternFields";
import { BriefcaseBusiness, SlidersHorizontal, ArrowLeftRight, Plus, Pencil, Gauge, Fuel, Utensils, ChevronRight, Layers, Clock3, MessageSquare, CalendarDays, ClipboardCheck } from "lucide-react";
import { FuelSettingsEditor } from "./FuelSettingsEditor";
import { MealSettingsEditor } from "./MealSettingsEditor";
import { SalaryEstimationEditor } from "./SalaryEstimationEditor";
import { DEFAULT_PENDING_ESTIMATION_PERCENT,readPendingEstimationPercent } from "./salaryEstimation";
import { EquityFields, MealFields } from "./BenefitFields";
import {DEFAULT_MEAL_SAVING,readMealSaving,benefitNumbers,equityBenefit,equityFields,isMealBenefit,mealBenefit,mealFields,mealLabel,mealTypes,validateBenefitValues} from "./offerBenefits";
import { BonusFields } from "./BonusFields";
import {SalaryFields} from "./SalaryFields";
import {readSalaryDraft,salaryDraftFor,type SalaryDraft} from "./fixedSalaryRange";
import { annualBonusAmount, annualizeGrossSalary, BONUS_ID, FIXED_ID, isFixedSalaryConcept, isMonetaryBonus } from "./bonusAmount";
import { GroupWeightsMixer } from "./GroupWeightsMixer";
import { Editor, Fold, compactButton, primaryButton } from "./OfferLayout";
import { ScoreLabel, TotalScoreBar, pointsText } from "./PointsBreakdown";
import { ScoringFields, conceptUnitText, inputStyle, scoreModeNames } from "./ScoringFields";
import { readAmount,savedRouteMinutes,routeDistance,routeMinutes,routeHoursPerWeek,confirmedOfficeDaysPerWeek } from "./decisionMetrics";
import {
  ConceptGroup,
  Concept,
  JobOffer,
  OfferStatus,
  WorkModality,
} from "./types";
import {
  DEFAULT_FUEL_SETTINGS,
  readFuelSettings,
  fuelSummary,
  type FuelSettings,
  evaluateJobOffers,
  offerInputOwners,
  normalizeOfferConcept,
  conceptSource,
  scoreScale,
  templateWeights,
} from "./initialData";

const errorNotice="sticky -top-3 z-10 rounded-lg border border-rose-500/30 bg-card px-3 py-2 text-sm font-bold text-rose-700 dark:text-rose-400";

type ActiveTab = "comparison" | "offers_crud" | "settings";

const defaultTemplate=createDecisionPreset();

export function JobOfferEvaluatorModule({previewExample=false}:{previewExample?:boolean}={}) {
  const { storageKey } = useWorkspace();
  const [example,setExample]=useState<DecisionWorkspace>();
  const openExample=()=>{
    let stored:DecisionWorkspace|null=null;
    try{stored=readDecisionExample(JSON.parse(sessionStorage.getItem(storageKey(exampleKey))??"null"));}catch{}
    setExample(stored??{...defaultTemplate,offers:createDecisionDemoOffers(),fuel:DEFAULT_FUEL_SETTINGS,mealSaving:DEFAULT_MEAL_SAVING,pendingEstimationPercent:DEFAULT_PENDING_ESTIMATION_PERCENT,gates:{maxCommuteHoursPerWeek:4}});
    window.scrollTo({top:0,behavior:"instant"});
  };
  const openFreshExample=()=>{
    const [reference,demo]=createDecisionDemoOffers();
    setExample({...defaultTemplate,offers:withPreviewExamples([],reference,demo,defaultTemplate.concepts),fuel:DEFAULT_FUEL_SETTINGS,mealSaving:DEFAULT_MEAL_SAVING,pendingEstimationPercent:DEFAULT_PENDING_ESTIMATION_PERCENT,gates:{maxCommuteHoursPerWeek:4}});
    window.scrollTo({top:0,behavior:"instant"});
  };
  return <JobOffersWorkspace key={example?"example":"decision"} sandbox={example} previewExample={previewExample&&!example}
    onExample={openExample} onFreshExample={openFreshExample} onExit={()=>{setExample(undefined);window.scrollTo({top:0,behavior:"instant"});}}/>;
}

function JobOffersWorkspace({sandbox,onExample,onFreshExample,onExit,previewExample}:{
  sandbox?:DecisionWorkspace;onExample:()=>void;onFreshExample:()=>void;onExit:()=>void;previewExample:boolean;
}) {
  const { scopedFetch, storageKey, readOnly } = useWorkspace();
  const [groups, setGroups] = useState<ConceptGroup[]>(sandbox?.groups??defaultTemplate.groups);
  const [concepts, setConcepts] = useState<Concept[]>(sandbox?.concepts??defaultTemplate.concepts);
  const [offers, setOffers] = useState<JobOffer[]>(sandbox?.offers??[]);
  const [fuel,setFuel]=useState<FuelSettings>(sandbox?.fuel??DEFAULT_FUEL_SETTINGS);
  const [mealSaving,setMealSaving]=useState(sandbox?.mealSaving??DEFAULT_MEAL_SAVING);
  const [showMealSettings,setShowMealSettings]=useState(false);
  const [pendingEstimationPercent,setPendingEstimationPercent]=useState(()=>readPendingEstimationPercent(sandbox?.pendingEstimationPercent));
  const [showSalaryEstimation,setShowSalaryEstimation]=useState(false);
  const [gates,setGates]=useState<DecisionGates>(()=>sandbox?initializeConceptGates(sandbox.gates,sandbox.concepts,null):EMPTY_DECISION_GATES);
  const [showFuelSettings,setShowFuelSettings]=useState(false);
  const [showDecisionGates,setShowDecisionGates]=useState(false);
  const [localWarning,setLocalWarning]=useState(false);

  const [offerDetailId,setOfferDetailId]=useState(()=>sandbox?.offers.some(o=>o.id===PREVIEW_CANDIDATE_ID)?PREVIEW_CANDIDATE_ID:"");
  const sampleLinkHandled=useRef(false);
  const [offerFilter,setOfferFilter]=useState<"active"|"closed"|"all"|"activity">("active");
  const [activeTab, setActiveTab] = useState<ActiveTab>(sandbox&&sandbox.offers.length>=2&&!sandbox.offers.some(o=>o.id===PREVIEW_CANDIDATE_ID)?"comparison":"offers_crud");
  const [isLoading, setIsLoading] = useState<boolean>(!sandbox);
  const [statusMessage, setStatusMessage] = useState<string>("");

  const [referenceId,setOfferIdA]=useState("");
  const [candidateId,setOfferIdB]=useState("");
  const offerIdA=offers.find(o=>o.id===referenceId)?.id??offers.find(o=>o.isCurrent)?.id??offers[0]?.id??"";
  const offerIdB=offers.find(o=>o.id===candidateId&&o.id!==offerIdA)?.id??offers.find(o=>o.id!==offerIdA)?.id??"";

  const [collapsedSettingsGroups, setCollapsedSettingsGroups] = useState<Record<string, boolean>>({});

  const toggleSettingsGroupCollapse = (id: string) => setCollapsedSettingsGroups(previous => previous[id]===false ? {} : {[id]:false});

  // Offer Modal State
  const [showOfferModal, setShowOfferModal] = useState<boolean>(false);
  const [offerError,setOfferError]=useState("");
  const [offerSection,setOfferSection]=useState<OfferFormSection>("position");
  const [invalidOfferField,setInvalidOfferField]=useState("");
  const [editingOffer, setEditingOffer] = useState<JobOffer | null>(null);

  const [offerTitle, setOfferTitle] = useState<string>("");
  const [offerCompany, setOfferCompany] = useState<string>("");
  const [offerLocation, setOfferLocation] = useState<string>("");
  const [offerWorkModality, setOfferWorkModality] = useState<WorkModality>("hibrido");
  const [offerWorkConfirmed,setOfferWorkConfirmed]=useState(false);
  const [offerOfficeDays, setOfferOfficeDays] = useState<number|null>(null);
  const [offerAnnualHours, setOfferAnnualHours] = useState("");
  const [offerAnnualDays, setOfferAnnualDays] = useState("");
  const [offerDailyHours,setOfferDailyHours]=useState("");
  const [offerIsCurrent, setOfferIsCurrent] = useState<boolean>(false);
  const [applicationDraft,setApplicationDraft]=useState(()=>opportunityDraft());
  const [salaryDraft,setSalaryDraft]=useState<SalaryDraft>(()=>salaryDraftFor(undefined,undefined));
  const [offerBonusMode,setOfferBonusMode]=useState<"amount"|"percent">("amount");
  const [offerBonusPercent,setOfferBonusPercent]=useState("");
  const [offerValues, setOfferValues] = useState<Record<string, number | boolean>>({});
  const [offerConceptNotes, setOfferConceptNotes] = useState<Record<string, string>>({});

  // Commute Car Inputs
  const [offerCommuteKm, setOfferCommuteKm] = useState("");
  const [offerRouteMinutes,setOfferRouteMinutes]=useState("");

  // Concept Modal State
  const [showConceptModal, setShowConceptModal] = useState<boolean>(false);
  const [conceptError,setConceptError]=useState("");
  const [conceptSection,setConceptSection]=useState<"data"|"points">("data");
  const [editingConcept, setEditingConcept] = useState<Concept | null>(null);
  const [conceptName, setConceptName] = useState<string>("");
  const [conceptGroupId, setConceptGroupId] = useState<string>("g_direct");
  const [conceptDescription, setConceptDescription] = useState<string>("");
  const [conceptIsGate,setConceptIsGate]=useState(false);
  const [scoring, setScoring] = useState<Partial<Concept>>({});
  const [offerPersonalScores, setOfferPersonalScores] = useState<Record<string, number>>({});
  const [offerNotes, setOfferNotes] = useState("");

  // Group Modal State
  const [showGroupModal, setShowGroupModal] = useState<boolean>(false);
  const [groupError,setGroupError]=useState("");
  const [showGroupWeights,setShowGroupWeights]=useState(false);
  const [editingGroup, setEditingGroup] = useState<ConceptGroup | null>(null);
  const [groupName, setGroupName] = useState<string>("");
  const [groupDescription, setGroupDescription] = useState<string>("");

  const go = (next: ActiveTab) => {
    setActiveTab(next);
    window.scrollTo({top:0,behavior:"instant"});
  };
  const revision = useRef<string|null>(null);
  const writing = useRef(false);
  const [isSaving,setIsSaving]=useState(false);
  const [loadBlocked,setLoadBlocked]=useState(false);
  const [loadAttempt,reloadWorkspace]=useState(0);
  const [hasBackup,setHasBackup]=useState(false);
  const unsynced=useRef<string|null>(null);
  const localKey = storageKey("job_offer_decision_draft");
  const [canRetry, setCanRetry] = useState(false);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    if(sandbox)return;
    let disposed = false;
    async function loadData() {
      let draft: {offers:JobOffer[];concepts:Concept[];groups:ConceptGroup[];fuel?:FuelSettings;mealSaving?:number;pendingEstimationPercent?:number;gates?:DecisionGates;revision:string|null} | null = null;
      try {
        const candidate=JSON.parse(sessionStorage.getItem(localKey)??"null");
        if(candidate&&Array.isArray(candidate.offers)&&Array.isArray(candidate.groups)&&Array.isArray(candidate.concepts)&&
          candidate.offers.every((o:JobOffer|null)=>o&&typeof o.id==="string"&&typeof o.title==="string"&&typeof o.company==="string"&&o.values&&typeof o.values==="object")&&
          candidate.groups.every((g:ConceptGroup|null)=>g&&typeof g.id==="string"&&typeof g.name==="string")&&
          candidate.concepts.every((c:Concept|null)=>c&&typeof c.id==="string")&&
          (candidate.revision===null||typeof candidate.revision==="string"))draft=candidate;
      } catch {}
      const applyWorkspace=(data:NonNullable<typeof draft>)=>{
        setOffers(data.offers);setConcepts(data.concepts.map(normalizeOfferConcept));setGroups(data.groups);setFuel(readFuelSettings(data.fuel));setMealSaving(readMealSaving(data.mealSaving));setPendingEstimationPercent(readPendingEstimationPercent(data.pendingEstimationPercent));
        const current=data.offers.find(o=>o.isCurrent);
        setGates(initializeConceptGates(data.gates,data.concepts,current?annualizeGrossSalary(current.values,data.concepts):null));
      };
      try {
        const res=await scopedFetch("/api/job-offer-evaluator",{cache:"no-store",signal:AbortSignal.timeout(12000)});
        if(!res.ok) throw Error("Workspace unavailable");
        const data=await res.json();
        if(disposed)return;
        revision.current=data.revision;
        setLoadBlocked(false);
        if(draft && draft.revision===data.revision){
          applyWorkspace({...draft,fuel:draft.fuel??data.fuel,mealSaving:draft.mealSaving??data.mealSaving,pendingEstimationPercent:draft.pendingEstimationPercent??data.pendingEstimationPercent,gates:draft.gates??data.gates});
          setCanRetry(true);setStatusMessage("Cambios pendientes de sincronizar");
        }else{
          applyWorkspace(data);
          if(draft){setConflict(true);setStatusMessage("La nube tiene cambios más recientes. Descarga tu borrador antes de descartarlo.");}
        }
      } catch {
        if(disposed)return;
        setLoadBlocked(!draft);
        if(draft){applyWorkspace(draft);revision.current=draft.revision;setCanRetry(true);}
        setStatusMessage(draft?"Nube no disponible · mostrando el borrador local":"No se pudieron cargar tus ofertas.");
      } finally {if(!disposed)setIsLoading(false);}
    }
    void loadData();
    return ()=>{disposed=true;};
  }, [loadAttempt,sandbox]);

  const mutationsBlocked=readOnly||loadBlocked||conflict||isSaving;

  useEffect(()=>{
    if(!canRetry&&!isSaving&&!conflict)return;
    const warn=(event:BeforeUnloadEvent)=>{
      if(unsynced.current&&!hasBackup)event.preventDefault();
    };
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[canRetry,isSaving,conflict,hasBackup]);

  function savePreview(data:DecisionWorkspace){
    if(!sandbox)return;
    try{if(!readOnly)sessionStorage.setItem(storageKey(exampleKey),JSON.stringify(data));setLocalWarning(false);setStatusMessage("Guardado");}
    catch{setLocalWarning(true);setStatusMessage("No se pudo guardar en este navegador. Los cambios se perderán al salir.");}
  }

  function allowLeavingPreview(){
    return !localWarning||window.confirm("El navegador no pudo guardar esta prueba. ¿Salir y perder los cambios sin guardar?");
  }

  async function saveData(nextOffers:JobOffer[],nextConcepts:Concept[],nextGroups:ConceptGroup[],nextFuel:FuelSettings=fuel,nextGates:DecisionGates=gates,nextMealSaving=mealSaving,nextPendingEstimationPercent=pendingEstimationPercent) {
    if(sandbox){
      setOffers(nextOffers);setConcepts(nextConcepts);setGroups(nextGroups);setFuel(nextFuel);setMealSaving(nextMealSaving);setPendingEstimationPercent(nextPendingEstimationPercent);setGates(nextGates);
      savePreview({offers:nextOffers,concepts:nextConcepts,groups:nextGroups,fuel:nextFuel,mealSaving:nextMealSaving,pendingEstimationPercent:nextPendingEstimationPercent,gates:nextGates});
      return;
    }
    if(writing.current||conflict||loadBlocked)return;
    writing.current=true;setIsSaving(true);
    setOffers(nextOffers);setConcepts(nextConcepts);setGroups(nextGroups);setFuel(nextFuel);setMealSaving(nextMealSaving);setPendingEstimationPercent(nextPendingEstimationPercent);setGates(nextGates);
    const snapshot={offers:nextOffers,concepts:nextConcepts,groups:nextGroups,fuel:nextFuel,mealSaving:nextMealSaving,pendingEstimationPercent:nextPendingEstimationPercent,gates:nextGates,revision:revision.current};
    unsynced.current=JSON.stringify(snapshot);
    let backedUp=false;
    try{if(!readOnly)sessionStorage.setItem(localKey,unsynced.current);backedUp=true;}catch{}
    setHasBackup(backedUp);
    setStatusMessage("Guardando…");
    try{
      const res=await scopedFetch("/api/job-offer-evaluator",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"full_sync",...snapshot}),signal:AbortSignal.timeout(12000)});
      if(res.status===409){
        setConflict(true);setCanRetry(false);
        setStatusMessage("Otra pestaña guardó antes. Tus cambios no se han sobrescrito: descarga el borrador antes de descartarlo.");
        return;
      }
      if(!res.ok)throw Error(res.status===400||res.status===413?"invalid":"offline");
      const data=await res.json();revision.current=data.revision;
      try {if(sessionStorage.getItem(localKey)===unsynced.current)sessionStorage.removeItem(localKey);} catch {}
      unsynced.current=null;
      setCanRetry(false);setStatusMessage("Guardado");
    }catch(error){
      setCanRetry(true);
      setStatusMessage(error instanceof Error&&error.message==="invalid"
        ?"La nube rechazó estos datos. Puedes corregirlos o descargar el borrador."
        :backedUp?"Guardado en este navegador · pendiente de sincronizar":"No guardado. Descarga un borrador antes de salir.");
    }finally{
      writing.current=false;setIsSaving(false);
    }
  }

  function downloadDraft(){
    let raw=unsynced.current;
    try{raw??=sessionStorage.getItem(localKey);}catch{}
    if(!raw)return;
    const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="borrador-ofertas.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  const markedGates=new Set(markedGateIds(gates));
  const activeGates=markedGates.size;
  const weights = useMemo(()=>templateWeights(concepts,groups),[concepts,groups]);
  const weightSegments=weights.map(({group,baseMax})=>({name:group.name,value:baseMax}));
  const evaluationResults = useMemo(() => {
    return evaluateJobOffers(offers, concepts, groups,fuel,mealSaving);
  }, [offers, concepts, groups,fuel,mealSaving]);

  const currentOffer=offers.find(o=>o.isCurrent);
  const addExample=(includeCandidate:boolean,openCandidate=false)=>{
    if(!previewExample||mutationsBlocked||canRetry||writing.current)return;
    const [reference,demo]=createDecisionDemoOffers();
    const next=withPreviewExamples(offers,reference,demo,concepts,includeCandidate);
    if(next.length!==offers.length)void saveData(next,concepts,groups);
    if(openCandidate){
      setOfferFilter("all");setOfferDetailId(PREVIEW_CANDIDATE_ID);
    }else if(includeCandidate)setOfferFilter("active");
  };
  // Only an explicit test-example link activates this one-shot action, and only
  // in the isolated preview branch. Keep any existing real reference untouched.
  useEffect(()=>{
    if(!previewExample||sandbox||isLoading||mutationsBlocked||canRetry||sampleLinkHandled.current)return;
    const url=new URL(window.location.href);
    if(url.searchParams.get("ejemplo")!=="actual")return;
    sampleLinkHandled.current=true;
    url.searchParams.delete("ejemplo");
    window.history.replaceState(window.history.state,"",url);
    const alreadyExample=currentOffer?.id==="decision-demo-current"||currentOffer?.id===PREVIEW_REFERENCE_ID||currentOffer?.id.startsWith(PREVIEW_REFERENCE_ID+"-");
    if(currentOffer&&!alreadyExample)onFreshExample();
    else addExample(true,true);
  },[previewExample,sandbox,isLoading,mutationsBlocked,canRetry,currentOffer,addExample,onFreshExample]);

  const closedCount=offers.filter(isClosedApplication).length;
  const activities=allApplicationEvents(offers);
  const visibleResults=evaluationResults.filter(result=>{
    const offer=offers.find(o=>o.id===result.offerId);
    return offer&&(offerFilter==="all"||(offerFilter==="closed"?isClosedApplication(offer):!isClosedApplication(offer)));
  }).sort((a,b)=>Number(b.offerId===currentOffer?.id)-Number(a.offerId===currentOffer?.id));
  const selectedDetail=offers.find(offer=>offer.id===offerDetailId);
  const selectedResult=evaluationResults.find(result=>result.offerId===offerDetailId);
  const detailGateResult=selectedDetail?evaluateDecisionGates(selectedDetail,concepts,gates,fuel,mealSaving):null;
  const compareFrom=(offer:JobOffer)=>{
    if(offer.id===offerIdA)setOfferIdA(offers.find(o=>o.id===offerIdB&&o.id!==offer.id)?.id??offers.find(o=>o.id!==offer.id)?.id??offer.id);
    setOfferIdB(offer.id);setOfferDetailId("");go("comparison");
  };

  // Modality helper formatter
  const formatModalityText = (offer?: JobOffer, compact=false) => {
    if (!offer) return "";
    const city = offer.location ? `${offer.location} • ` : "";
    const office=confirmedOfficeDaysPerWeek(offer);
    if (office===0) return `${city}100% Remoto`;
    if (office===5) return `${city}${compact?"Presencial":"100% Presencial (5d oficina)"}`;
    if (office!==null&&office>0&&office<5) {
      if(compact)return `${city}Híbrido (${office}d oficina)`;
      const remote = Math.max(0, 5 - office);
      return `${city}Híbrido (${office}d oficina / ${remote}d teletrabajo)`;
    }
    return city+"Modalidad por confirmar";
  };

  // Handle Offer Modal
  const handleOpenOfferModal = (offerToEdit?: JobOffer, section:OfferFormSection="position", addActivity=false) => {
    setOfferError("");setOfferSection(section);setInvalidOfferField("");
    setSalaryDraft(salaryDraftFor(offerToEdit,concepts.find(isFixedSalaryConcept)));
    setApplicationDraft({...opportunityDraft(offerToEdit),...(addActivity?{entry:activityDraft()}: {})});
    setOfferWorkConfirmed(!!offerToEdit&&(!!offerToEdit.workModality||confirmedOfficeDaysPerWeek(offerToEdit)!==null));
    if (offerToEdit) {
      setEditingOffer(offerToEdit);
      setOfferTitle(offerToEdit.title);
      setOfferCompany(offerToEdit.company);
      setOfferLocation(offerToEdit.location || "");
      const confirmed=confirmedOfficeDaysPerWeek(offerToEdit);
      setOfferWorkModality(offerToEdit.workModality||(confirmed===0?"remoto":confirmed===5?"presencial":"hibrido"));
      setOfferOfficeDays(confirmed);
      setOfferAnnualHours(offerToEdit.annualWorkHours?.toString() ?? "");
      setOfferAnnualDays(offerToEdit.annualWorkDays?.toString() ?? "");
      setOfferDailyHours(offerToEdit.workHoursPerDay?.toString()??"");
      setOfferIsCurrent(offerToEdit.isCurrent);
      setOfferBonusMode(offerToEdit.annualBonusPercent===undefined?"amount":"percent");
      setOfferBonusPercent(offerToEdit.annualBonusPercent?.toString()??"");
      setOfferValues(offerToEdit.values || {});
      setOfferConceptNotes(offerToEdit.conceptNotes || {});
      setOfferCommuteKm(offerToEdit.commuteKmOneWay?.toString() ?? "");
      const minutes=savedRouteMinutes(offerToEdit);
      setOfferRouteMinutes(minutes===null?"":String(minutes/2));
      setOfferPersonalScores(offerToEdit.personalScores ?? {});
      setOfferNotes(offerToEdit.notes ?? "");
    } else {
      setEditingOffer(null);
      setOfferTitle("");
      setOfferCompany("");
      setOfferLocation("Madrid");
      setOfferWorkModality("hibrido");
      setOfferOfficeDays(null);
      setOfferAnnualHours("");
      setOfferAnnualDays("");
      setOfferDailyHours("");
      setOfferIsCurrent(offers.length === 0);
      setOfferBonusMode("amount");setOfferBonusPercent("");
      setOfferValues({});
      setOfferPersonalScores({});
      setOfferNotes("");
      setOfferConceptNotes({});
      setOfferCommuteKm("");
      setOfferRouteMinutes("");
    }
    setShowOfferModal(true);
  };

  const registerReference=()=>{
    if(mutationsBlocked)return;
    setOfferDetailId("");
    handleOpenOfferModal(currentOffer,currentOffer?"evaluation":"position");
    if(!currentOffer)setOfferIsCurrent(true);
  };

  const handleModalityChange = (modality:WorkModality) => {
    setOfferWorkConfirmed(true);
    setOfferWorkModality(modality);
    if(modality!=="hibrido")setOfferOfficeDays(null);
  };
  const draftRemote=!offerWorkConfirmed?-1:offerWorkModality==="remoto"?5:offerWorkModality==="presencial"?0:offerOfficeDays===null?-1:5-offerOfficeDays;

  useEffect(()=>{
    if(!invalidOfferField||!showOfferModal)return;
    const input=Array.from(document.querySelectorAll<HTMLInputElement>("dialog[open] input")).find(e=>e.getAttribute("aria-label")===invalidOfferField);
    const folds:HTMLDetailsElement[]=[];
    for(let fold=input?.closest("details");fold;fold=fold.parentElement?.closest("details"))folds.unshift(fold);
    for(const fold of folds)fold.open=true;
    input?.focus();
    input?.scrollIntoView({block:"nearest"});
  },[invalidOfferField,showOfferModal,offerSection]);

  const offerValidationError=(message:string,field:string)=>{
    const evaluationField=field===concepts.find(isFixedSalaryConcept)?.name||field.startsWith("Salario ")||Object.values(benefitNumbers).some(entry=>entry.label===field)||field.startsWith("Bonus (")||field==="Distancia de ida (km)"||field==="Tiempo de ida (min)";
    setOfferSection(evaluationField?"evaluation":"position");
    setOfferError(message);setInvalidOfferField(field);
  };

  const salaryConcept=concepts.find(isFixedSalaryConcept);
  const updateSalaryDraft=(next:SalaryDraft)=>{
    setSalaryDraft(next);
    setOfferError("");setInvalidOfferField("");
    if(!salaryConcept)return;
    const parsed=readSalaryDraft(next,salaryConcept);
    setOfferValues(previous=>{
      const values={...previous};
      if(parsed.value===undefined)delete values[FIXED_ID];else values[FIXED_ID]=parsed.value;
      return values;
    });
  };
  const setBenefitValue=(key:string,value:number|undefined)=>{
    setOfferError("");setInvalidOfferField("");
    setOfferValues(previous=>{
      const next={...previous};
      if(value===undefined)delete next[key];else next[key]=value;
      if(key===mealFields.kind&&value!==previous[key]) {
        for(const field of [mealFields.face,mealFields.used])delete next[field];
      }
      if(key===equityFields.kind&&value!==previous[key]) {
        delete next[equityFields.investment];delete next[equityFields.value];
      }
      return next;
    });
  };
  const equityGroup=groups.find(g=>g.id===(concepts.find(c=>c.id==="c_salary_base")?.groupId??"g_direct"))?.id;
  const equityEditor=<Fold label="Acciones para empleados" quiet nested meta={equityBenefit(offerValues).kind==="available"?"Disponible":undefined}>
    <EquityFields values={offerValues} onChange={setBenefitValue}/>
  </Fold>;
  const mealOffer={values:offerValues,annualWorkDays:offerAnnualDays===""?undefined:Number(offerAnnualDays),
    annualWorkHours:offerAnnualHours===""?undefined:Number(offerAnnualHours),workHoursPerDay:offerDailyHours===""?undefined:Number(offerDailyHours)};
  const calendar=workCalendar(mealOffer);
  const renderMealFields=(concept?:Concept)=><MealFields {...mealOffer} mealSaving={mealSaving} concept={concept}
    onChange={setBenefitValue} onCalendar={()=>{setOfferSection("position");setInvalidOfferField("Días trabajados al año");}}/>;
  const fallbackMeal=!concepts.some(isMealBenefit)&&<Fold label="Comida" quiet nested>{renderMealFields()}</Fold>;

  const handleSaveOffer = () => {
    if(!offerTitle.trim()||!offerCompany.trim()){
      offerValidationError("Introduce el título y la empresa.",!offerTitle.trim()?"Título del puesto":"Empresa");
      return;
    }
    const parsedSalary=salaryConcept?readSalaryDraft(salaryDraft,salaryConcept):undefined;
    if(parsedSalary?.error){
      offerValidationError(parsedSalary.error,parsedSalary.field==="fixed"?salaryConcept!.name:parsedSalary.field==="min"?"Salario mínimo del rango":"Salario máximo del rango");return;
    }
    const annualWorkHours=offerAnnualHours===""?undefined:readAmount(Number(offerAnnualHours),8760);
    const annualWorkDays=offerAnnualDays===""?undefined:readAmount(Number(offerAnnualDays),366);
    const workHoursPerDay=offerDailyHours===""?undefined:Number(offerDailyHours);
    if(workHoursPerDay!==undefined&&!isWorkHoursPerDay(workHoursPerDay)){
      offerValidationError("Introduce una jornada de 0,25 a 24 horas.","Horas de una jornada");return;
    }
    if(offerAnnualHours!==""&&!annualWorkHours){
      offerValidationError("Introduce horas válidas o deja el campo en blanco.","Horas de trabajo al año");return;
    }
    if(offerAnnualDays!==""&&(!annualWorkDays||!Number.isInteger(annualWorkDays))){
      offerValidationError("Introduce entre 1 y 366 días laborables o deja el campo en blanco.","Días trabajados al año");return;
    }
    if(draftRemote<5&&offerCommuteKm!==""&&(!Number.isFinite(Number(offerCommuteKm))||Number(offerCommuteKm)<0)){
      offerValidationError("Introduce una distancia válida o deja el campo en blanco.","Distancia de ida (km)");return;
    }
    if(draftRemote<5&&offerRouteMinutes!==""&&readAmount(Number(offerRouteMinutes),720)===null){
      offerValidationError("Introduce los minutos de ida (0 a 720) o deja el campo en blanco.","Tiempo de ida (min)");return;
    }
    const oneWay=offerRouteMinutes===""?null:readAmount(Number(offerRouteMinutes),720);
    const routeMinutesToSave=oneWay===null?undefined:oneWay*2;
    const bonusConcept=concepts.find(isMonetaryBonus);
    const enteredBonusAmount=offerValues[BONUS_ID];
    if(bonusConcept&&offerBonusMode==="amount"&&enteredBonusAmount!==undefined&&readAmount(enteredBonusAmount)===null){
      offerValidationError("Introduce un importe de bonus válido o deja el campo en blanco.",bonusConcept.unit==="EUR_MONTH"?"Bonus (€/mes)":"Bonus (€/año)");return;
    }
    const percent=offerBonusPercent===""?null:readAmount(Number(offerBonusPercent));
    if(bonusConcept&&offerBonusMode==="percent"&&offerBonusPercent!==""&&percent===null){
      offerValidationError("Introduce un porcentaje válido o deja el campo en blanco.","Bonus (% del bruto fijo)");return;
    }
    if(concepts.some(isTrainingAccess)&&offerValues[TRAINING_ID]!==undefined&&readAmount(offerValues[TRAINING_ID],1e6)===null){
      offerValidationError("Introduce un presupuesto anual válido o deja el campo en blanco.","Presupuesto anual de formación");return;
    }
    if(!validateBenefitValues(offerValues)){
      const invalid=Object.entries(benefitNumbers).find(([key,{max}])=>offerValues[key]!==undefined&&
        readAmount(offerValues[key],max)===null);
      offerValidationError(invalid?"Revisa el importe.":"El valor que aprovechas no puede superar el importe del cheque.",
        invalid?.[1].label??benefitNumbers[mealFields.used].label);
      return;
    }
    const application=offerIsCurrent?{application:editingOffer?.application,status:"current" as const,error:undefined}:applicationFromDraft(applicationDraft,editingOffer??undefined);
    if(application.error!==undefined){setOfferSection("application");setOfferError(application.error);return;}
    let updatedOffers = [...offers];

    if (offerIsCurrent) {
      updatedOffers = updatedOffers.map((o) => ({
        ...o,
        isCurrent: false,
        status: o.status === "current" ? ("received" as OfferStatus) : o.status,
      }));
    }

    // Keep the legacy saved value in sync, but never ask for it twice.
    const finalValues:Record<string,number|boolean>={...offerValues};
    if(salaryConcept){
      if(parsedSalary?.value===undefined)delete finalValues[FIXED_ID];else finalValues[FIXED_ID]=parsedSalary.value;
    }
    if(draftRemote>=0)finalValues.c_telework=draftRemote;
    else delete finalValues.c_telework;
    if(bonusConcept&&offerBonusMode==="percent")delete finalValues[BONUS_ID];
    // Keep old snapshots and the default commute criterion readable in older versions.
    const legacyTime=concepts.find(c=>c.id==="c_commute");
    if(!legacyTime||conceptSource(legacyTime)==="commute_time"||conceptSource(legacyTime)==="commute_week"){
      if(routeMinutesToSave===undefined)delete finalValues.c_commute;
      else finalValues.c_commute=routeMinutesToSave;
    }

    const offerId = editingOffer ? editingOffer.id : `offer_${crypto.randomUUID()}`;
    const newOffer: JobOffer = {
      ...editingOffer,
      id: offerId,
      title: offerTitle.trim(),
      company: offerCompany.trim(),
      location: offerLocation.trim(),
      workModality: offerWorkConfirmed?offerWorkModality:undefined,
      officeDaysPerWeek:draftRemote<0?undefined:5-draftRemote,
      isCurrent: offerIsCurrent,
      status: application.status,
      application: application.application,
      values: finalValues,
      fixedSalaryRange:salaryConcept?parsedSalary?.range:editingOffer?.fixedSalaryRange,
      annualBonusPercent:bonusConcept?(offerBonusMode==="percent"?percent:undefined):editingOffer?.annualBonusPercent,
      conceptNotes: offerConceptNotes,
      personalScores: offerPersonalScores,
      notes: offerNotes,
      createdAt: editingOffer?.createdAt ?? new Date().toISOString(),
      annualWorkHours: annualWorkHours ?? undefined,
      annualWorkDays: annualWorkDays ?? undefined,
      workHoursPerDay,
      commuteKmOneWay:offerCommuteKm===""?undefined:(readAmount(Number(offerCommuteKm))??undefined),
      commuteMinutesRoundTrip:routeMinutesToSave,
      updatedAt: new Date().toISOString(),
    };

    if (editingOffer) {
      updatedOffers = updatedOffers.map((o) => (o.id === offerId ? newOffer : o));
    } else {
      updatedOffers.push(newOffer);
    }

    saveData(updatedOffers, concepts, groups);
    if(!editingOffer)setOfferFilter(isClosedApplication(newOffer)?"closed":"active");
    else if(offerFilter==="active"&&isClosedApplication(newOffer))setOfferFilter("closed");
    else if(offerFilter==="closed"&&!isClosedApplication(newOffer))setOfferFilter("active");
    setShowOfferModal(false);
  };

  const handleCloseProcess=(offer:JobOffer,entry:ActivityDraft):string|undefined=>{
    if(mutationsBlocked||writing.current)return "No se puede guardar en este momento.";
    if(offer.isCurrent||isClosedApplication(offer))return "Esta candidatura ya no está activa.";
    const application=applicationFromDraft({...opportunityDraft(offer),entry:{...entry,closing:true}},offer);
    if(application.error!==undefined)return application.error;
    const updated:JobOffer={...offer,application:application.application,status:application.status,updatedAt:new Date().toISOString()};
    void saveData(offers.map(item=>item.id===offer.id?updated:item),concepts,groups);
    if(offerFilter==="active")setOfferFilter("closed");
    setOfferDetailId("");
  };

  const handleDeleteOffer = (id: string) => {
    if(mutationsBlocked||writing.current||!offers.some(o=>o.id===id&&!o.isCurrent))return;
    void saveData(offers.filter(o=>o.id!==id),concepts,groups);
    setOfferDetailId("");
  };

  // Live estimated commute cost in modal
  const routeDraft = useMemo(() => {
    const values={...offerValues};
    delete values.c_commute;
    delete values.c_telework;
    const tempOffer: JobOffer = {
      id: "temp",
      title: "",
      company: "",
      location: offerLocation,
      workModality: offerWorkConfirmed?offerWorkModality:undefined,
      officeDaysPerWeek:draftRemote<0?undefined:5-draftRemote,
      isCurrent: false,
      status: "received",
      values,
      annualWorkDays: readAmount(Number(offerAnnualDays), 366) ?? undefined,
      annualWorkHours: readAmount(Number(offerAnnualHours), 8760) ?? undefined,
      workHoursPerDay:offerDailyHours===""?undefined:Number(offerDailyHours),
      commuteKmOneWay: offerCommuteKm === "" ? undefined : Number(offerCommuteKm),
      commuteMinutesRoundTrip:offerRouteMinutes===""?undefined:Number(offerRouteMinutes)*2,
    };
    return {fuel:comparisonFuel(tempOffer,fuel)??undefined,minutes:routeMinutes(tempOffer),distance:routeDistance(tempOffer),weekly:routeHoursPerWeek(tempOffer)};
  }, [
    offerLocation,
    offerWorkModality,
    offerWorkConfirmed,
    draftRemote,
    offerValues,
    offerAnnualDays,
    offerAnnualHours,
    offerDailyHours,
    offerCommuteKm,
    offerRouteMinutes,
    fuel,
  ]);

  // Concept Modal Handlers
  const handleOpenConceptModal = (c?: Concept, groupId?: string, section:"data"|"points"="data") => {
    setConceptError("");
    setEditingConcept(c ?? null);
    setConceptIsGate(!!c&&markedGates.has(c.id));
    setConceptSection(section);
    setConceptName(c?.name ?? "");
    setConceptGroupId(c?.groupId ?? groupId ?? groups[0]?.id ?? "");
    setConceptDescription(c?.description ?? "");
    setScoring(c ?? {unit:"SCORE_10",weight:5,isPositive:true,scoreMode:"personal"});
    setShowConceptModal(true);
  };

  const makeConcept = (): Concept => ({
    ...editingConcept, ...scoring,
    id: editingConcept?.id ?? "new",
    name: conceptName.trim(), description: conceptDescription, groupId: conceptGroupId,
    unit: scoring.unit ?? "SCORE_10", weight: scoring.weight ?? 5, isPositive: scoring.isPositive ?? true,
    type: !scoring.scoreMode && editingConcept ? editingConcept.type
      : scoring.scoreMode === "personal" || (scoring.objectiveSource && scoring.objectiveSource !== "value") ? "weighted_score"
      : scoring.unit === "EUR_YEAR" || scoring.unit === "EUR_MONTH" ? "monetary_direct"
      : scoring.monetaryEquivalencePerUnit ? "monetary_calculated" : "weighted_score",
  });

  const draftMaxPoints=()=>{
    const draft=makeConcept();
    const draftConcepts=[...concepts.filter(c=>c.id!==draft.id),draft];
    return templateWeights(draftConcepts,groups).find(g=>g.group.id===draft.groupId)?.criteria.find(c=>c.concept.id===draft.id)?.maxPoints;
  };

  const validateConceptData=(next:Concept)=>{
    let error="";
    if(!next.name||!groups.some(g=>g.id===next.groupId)) error="Introduce un nombre y elige un grupo.";
    else if(next.scoreMode!=="personal"&&conceptSource(next)==="value"&&next.unit==="CUSTOM"&&!next.customUnit?.trim()) error="Indica el nombre de la unidad.";
    setConceptError(error);
    if(error)setConceptSection("data");
    return !error;
  };

  const handleSaveConcept = () => {
    const next = makeConcept();
    if(!validateConceptData(next))return;
    const [zero,ten] = scoreScale(next);
    const numeric=next.scoreMode!=="personal"&&!(conceptSource(next)==="value"&&next.unit==="BOOLEAN");
    if(numeric&&(next.scoreFunction==="curve"||next.scoreFunction==="steps")){
      const market=marketCompatible(next)&&next.scoreFunction==="curve";
      if(!validScorePoints(next.scorePoints,...(next.id==="c_telework"?[0,5] as const:[] as const))){
        setConceptSection("points");
        return setConceptError(next.id==="c_telework"?"Usa días distintos entre 0 y 5 y notas de 0 a 10.":market?"Usa al menos dos importes distintos y notas de 0 a 10.":"Usa al menos dos valores distintos y notas de 0 a 10.");
      }
      const points=[...next.scorePoints].sort((a,b)=>a.value-b.value);
      const changed=editingConcept?.scoreFunction!==next.scoreFunction||JSON.stringify(points)!==JSON.stringify(editingConcept?.scorePoints);
      if(market&&changed&&!validMarketCurve(points)){
        setConceptSection("points");
        return setConceptError("La nota no puede bajar al subir el salario fijo. Revisa los importes y las notas del baremo.");
      }
      next.scorePoints=points;
    }else{
      next.scoreFunction=undefined;
      next.scorePoints=undefined;
      if(next.scoreMode!=="personal"&&(!Number.isFinite(zero)||!Number.isFinite(ten)||zero===ten)){
        setConceptSection("points");return setConceptError("La escala debe tener dos valores distintos.");
      }
    }
    if (!Number.isFinite(next.weight)||next.weight<0||next.weight>10||(next.personalWeight!==undefined&&(next.personalWeight<0||next.personalWeight>100))||(next.bonusPoints!==undefined&&(!Number.isFinite(next.bonusPoints)||next.bonusPoints<0||next.bonusPoints>20))) {setConceptSection("points");return setConceptError("Revisa el peso o los puntos extra.");}
    next.id = editingConcept?.id ?? `c_${crypto.randomUUID()}`;
    let nextOffers=offers;
    if(editingConcept&&isMonetaryBonus(editingConcept)&&!isMonetaryBonus(next)&&offers.some(offer=>offer.annualBonusPercent!==undefined)){
      setConceptSection("data");
      setConceptError("Ya hay ofertas con bonus porcentual. Crea otro concepto para cambiar el tipo de dato sin perder esos importes.");
      return;
    }
    if(editingConcept&&conceptSource(editingConcept)==="value"&&next.id!=="c_telework"&&
      offers.some(offer=>Object.hasOwn(offer.values,next.id))){
      const nextSource=conceptSource(next);
      const oldUnit=editingConcept.unit;
      if(nextSource!=="value"||oldUnit!==next.unit||
        (oldUnit==="CUSTOM"&&editingConcept.customUnit?.trim()&&editingConcept.customUnit.trim()!==next.customUnit?.trim())){
        const factor=nextSource!=="value"?null:oldUnit==="EUR_MONTH"&&next.unit==="EUR_YEAR"?12:
          oldUnit==="EUR_YEAR"&&next.unit==="EUR_MONTH"?1/12:null;
        if(factor===null){
          setConceptSection("data");
          setConceptError("Ya hay ofertas con este dato. Crea otro concepto para cambiar la unidad o el origen sin reinterpretar los datos guardados.");
          return;
        }
        if(!confirm("¿Convertir también los importes de las ofertas a la nueva unidad? Su equivalente anual no cambiará."))return;
        nextOffers=offers.map(offer=>{
          const value=offer.values[next.id];
          return typeof value==="number"?{...offer,values:{...offer.values,[next.id]:value*factor}}:offer;
        });
      }
    }
    saveData(nextOffers, editingConcept ? concepts.map(c=>c.id===next.id?next:c) : [...concepts,next], groups,fuel,toggleConceptGate(gates,next.id,conceptIsGate));
    setCollapsedSettingsGroups({[next.groupId]:false});
    setShowConceptModal(false);
  };

  const handleDeleteConcept = (id: string) => {
    if (confirm("¿Eliminar este concepto de la lista de evaluación?")) {
      const updatedConcepts = concepts.filter((c) => c.id !== id);
      saveData(offers, updatedConcepts, groups,fuel,toggleConceptGate(gates,id,false));
      setShowConceptModal(false);
    }
  };

  // Group Management Handlers
  const handleOpenGroupModal = (groupToEdit?: ConceptGroup) => {
    setGroupError("");
    if (groupToEdit) {
      setEditingGroup(groupToEdit);
      setGroupName(groupToEdit.name);
      setGroupDescription(groupToEdit.description || "");
    } else {
      setEditingGroup(null);
      setGroupName("");
      setGroupDescription("");
    }
    setShowGroupModal(true);
  };

  const handleSaveGroup = () => {
    if (!groupName.trim()) {
      setGroupError("Introduce un nombre para el grupo.");
      return;
    }

    const groupId = editingGroup ? editingGroup.id : `g_${crypto.randomUUID()}`;
    const newGroup: ConceptGroup = {
      id: groupId,
      name: groupName.trim(),
      description: groupDescription,
      color: editingGroup?.color||"emerald",
      weight: editingGroup ? editingGroup.weight : 0,
      weightLocked: editingGroup?.weightLocked,
    };

    let updatedGroups = [...groups];
    if (editingGroup) {
      updatedGroups = updatedGroups.map((g) => (g.id === groupId ? newGroup : g));
    } else {
      updatedGroups.push(newGroup);
    }

    saveData(offers, concepts, updatedGroups);
    setShowGroupModal(false);
  };

  const handleDeleteGroup = (groupId: string) => {
    if (groups.length <= 1) {
      setGroupError("Debe existir al menos un grupo de conceptos.");
      return;
    }

    const conceptsInGroup = concepts.filter((c) => c.groupId === groupId);
    const targetGroup = groups.find((g) => g.id !== groupId);

    if (conceptsInGroup.length > 0) {
      const confirmMessage = `Este grupo contiene ${conceptsInGroup.length} concepto(s). ¿Deseas reasignarlos a "${targetGroup?.name}" y eliminar el grupo?`;
      if (!confirm(confirmMessage)) return;
    } else {
      if (!confirm("¿Eliminar este grupo de conceptos?")) return;
    }

    let updatedConcepts = [...concepts];
    if (conceptsInGroup.length > 0 && targetGroup) {
      updatedConcepts = updatedConcepts.map((c) =>
        c.groupId === groupId ? { ...c, groupId: targetGroup.id } : c
      );
    }

    const updatedGroups = groups.filter((g) => g.id !== groupId);
    saveData(offers, updatedConcepts, updatedGroups);
    setShowGroupModal(false);
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("es-ES", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const formatValue = (concept: Concept, rawVal: number | boolean | undefined) => {
    if (rawVal === undefined || rawVal === null) return "Sin especificar";
    const source=conceptSource(concept);
    if(source==="commute_time")return `${pointsText(Number(rawVal))} min/día`;
    if(source==="commute_week"||concept.unit==="HOURS_WEEK")return `${pointsText(Number(rawVal))} h/semana`;
    if(source==="commute_distance")return `${pointsText(Number(rawVal))} km de ida`;
    if(source==="fuel")return `${formatCurrency(Number(rawVal))}/año`;
    if (concept.unit === "BOOLEAN") return rawVal ? "SÍ (Incluido)" : "NO (No incluido)";
    const num = Number(rawVal);
    if (isNaN(num) || num === 0) {
      if (concept.unit === "EUR_YEAR" || concept.unit === "EUR_MONTH") return "0 €";
      if (concept.unit === "DAYS_YEAR" || concept.unit === "DAYS_WEEK") return "0 días";
      if (concept.unit === "MINUTES_DAY") return "0 min";
      if (concept.unit === "SCORE_10") return "0/10";
      return "0";
    }

    switch (concept.unit) {
      case "EUR_YEAR":
        return `${num.toLocaleString("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:2})}/año`;
      case "EUR_MONTH":
        return `${num.toLocaleString("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:2})}/mes`;
      case "DAYS_YEAR":
        return `${num} días/año`;
      case "DAYS_WEEK":
        return `${num} días/sem`;
      case "KM":
        return `${pointsText(num)} km`;
      case "MINUTES_DAY":
        return `${num} min/día`;
      case "SCORE_10":
        return `${num}/10`;
      case "CUSTOM":
        return conceptUnitText(concept)?`${num} ${conceptUnitText(concept)}`:String(num);
      default:
        return `${num}`;
    }
  };

  const intakeOwners=useMemo(()=>offerInputOwners(groups.flatMap(g=>concepts.filter(c=>c.groupId===g.id))),[groups,concepts]);
  const draftBonusAmount=offerBonusMode==="percent"?annualBonusAmount({
    values:offerValues,
    annualBonusPercent:offerBonusPercent===""?null:readAmount(Number(offerBonusPercent)),
  },concepts):null;
  const carCostText=routeDraft.fuel===undefined?"pendiente de distancia o días de oficina":`${formatCurrency(routeDraft.fuel)}/año`;
  const workPatternFields=<WorkPatternFields modality={offerWorkModality} remote={draftRemote} known={offerWorkConfirmed}
    onModality={handleModalityChange} onRemote={n=>setOfferOfficeDays(5-n)}
    onUnknown={()=>{setOfferWorkConfirmed(false);setOfferOfficeDays(null);}}/>;
  const teamConfirmation=!offerIsCurrent&&gates.requireDirectReports?<YesNo label="¿Equipo directo confirmado?"
    value={typeof offerValues[DIRECT_REPORTS_CONFIRMED]==="boolean"?offerValues[DIRECT_REPORTS_CONFIRMED]:undefined}
    onChange={value=>setOfferValues(previous=>{const next={...previous};if(value===undefined)delete next[DIRECT_REPORTS_CONFIRMED];else next[DIRECT_REPORTS_CONFIRMED]=value;return next;})}/>:null;
  const renderRouteFields=(withTitle:boolean)=><div className="space-y-2 rounded-lg border border-border/70 bg-muted/45 px-2.5 py-2">
    {withTitle&&<p className="text-xs font-bold">Trayecto al trabajo</p>}
    {draftRemote<5?<div className="grid grid-cols-2 gap-2">
      <label className="block min-w-0 space-y-1 text-xs font-bold">Distancia
        <span className="block text-[11px] font-normal text-muted-foreground">km de ida</span>
        <input aria-label="Distancia de ida (km)" className={inputStyle} type="number" inputMode="decimal" step="any" min={0} placeholder="Ej. 12" value={offerCommuteKm}
          onChange={event=>{setOfferCommuteKm(event.target.value);setOfferError("");setInvalidOfferField("");}}/>
      </label>
      <label className="block min-w-0 space-y-1 text-xs font-bold">Tiempo
        <span className="block text-[11px] font-normal text-muted-foreground">min de ida</span>
        <input aria-label="Tiempo de ida (min)" className={inputStyle} type="number" inputMode="decimal" step="any" min={0} max={720} placeholder="Ej. 35" value={offerRouteMinutes}
          onChange={event=>{setOfferRouteMinutes(event.target.value);setOfferError("");setInvalidOfferField("");}}/>
      </label>
    </div>:<p className="text-xs text-muted-foreground">Sin trayecto en un puesto 100 % remoto.</p>}
    <div className="rounded-md bg-primary/5 px-2 py-1.5">
      {draftRemote<5&&routeDraft.minutes!==null&&<p className="text-xs font-bold">{pointsText(routeDraft.minutes)} min al día{routeDraft.weekly!==null&&<> · {`${pointsText(routeDraft.weekly)} h/semana`}</>}</p>}
      {routeDraft.weekly===null&&<p className="text-xs text-muted-foreground">El tiempo semanal necesita minutos de ida y días presenciales.</p>}
      <p className="text-xs font-bold text-primary">{draftRemote<5?"Combustible estimado si vas en coche:":"Combustible:"} {carCostText}</p>
    </div>
  </div>;
  const routeValue=(c:Concept)=>{
    const source=conceptSource(c);
    if(source==="fuel")return routeDraft.fuel;
    if(source==="commute_time")return routeDraft.minutes??undefined;
    if(source==="commute_week")return routeDraft.weekly??undefined;
    if(source==="commute_distance")return routeDraft.distance??undefined;
    return undefined;
  };

  const offerEvaluationGroups=showOfferModal?groups.flatMap(group=>{
    const criteria=concepts.filter(c=>c.groupId===group.id);
    if(!criteria.length&&group.id!==equityGroup)return [];
    const pointLimits=weights.find(w=>w.group.id===group.id)?.criteria;
    const eligible=pointLimits?.filter(entry=>entry.maxPoints>0&&!entry.concept.optional).length??0;
    const pending=criteria.filter(c=>{
      if(!pointLimits?.some(entry=>entry.concept.id===c.id&&entry.maxPoints>0))return false;
      const mode=c.scoreMode??"objective";
      const needsDatum=mode==="objective"||(mode==="both"&&(c.personalWeight??50)<100);
      const needsOpinion=mode==="personal"||(mode==="both"&&(c.personalWeight??50)>0);
      const missingDatum=conceptSource(c)!=="value"?routeValue(c)===undefined
        :isMonetaryBonus(c)&&offerBonusMode==="percent"?draftBonusAmount===null
        :c.id==="c_telework"?draftRemote<0:isMealBenefit(c)?mealBenefit(mealOffer,c,mealSaving).annual===null:offerValues[c.id]===undefined;
      return !c.optional&&((needsDatum&&missingDatum)||(needsOpinion&&!(c.id==="c_commute"&&draftRemote===5)&&offerPersonalScores[c.id]===undefined));
    }).length;
    return [{group,criteria,eligible,ready:eligible-pending}];
  }):[];
  const evaluationTotals=offerEvaluationGroups.reduce((sum,g)=>({eligible:sum.eligible+g.eligible,ready:sum.ready+g.ready}),{eligible:0,ready:0});

  const draftModel=useMemo(()=>({concepts,groups,fuel,mealSaving,pendingEstimationPercent}),[concepts,groups,fuel,mealSaving,pendingEstimationPercent]);
  const draftValues={...offerValues};
  if(draftRemote>=0)draftValues.c_telework=draftRemote;else delete draftValues.c_telework;
  delete draftValues.c_commute;
  if(offerBonusMode==="percent")delete draftValues[BONUS_ID];
  const draftOffer:JobOffer={id:editingOffer?.id??"draft",title:offerTitle,company:offerCompany,location:offerLocation,
    isCurrent:offerIsCurrent,status:offerIsCurrent?"current":draftStatus(applicationDraft),values:draftValues,personalScores:offerPersonalScores,
    workModality:offerWorkConfirmed?offerWorkModality:undefined,officeDaysPerWeek:draftRemote<0?undefined:5-draftRemote,
    annualWorkDays:offerAnnualDays===""?undefined:Number(offerAnnualDays),annualWorkHours:offerAnnualHours===""?undefined:Number(offerAnnualHours),
    workHoursPerDay:offerDailyHours===""?undefined:Number(offerDailyHours),
    commuteKmOneWay:offerCommuteKm===""?undefined:Number(offerCommuteKm),
    commuteMinutesRoundTrip:offerRouteMinutes===""?undefined:Number(offerRouteMinutes)*2,
    annualBonusPercent:offerBonusMode==="percent"?(offerBonusPercent===""?null:readAmount(Number(offerBonusPercent))):undefined};
  const draftBounds=showOfferModal&&offerSection==="application"?scoreBounds(evaluateJobOffers([draftOffer],concepts,groups,fuel,mealSaving)[0]):{low:0,high:0,total:0,coverage:0};
  if(loadBlocked&&!isLoading)return <section className="mx-auto max-w-xl space-y-3 rounded-xl border border-border bg-card p-4">
    <h1 className="font-black">No se pudieron cargar tus ofertas</h1>
    <p className="text-sm text-muted-foreground">No se han modificado tus datos. Comprueba la conexión e inténtalo otra vez.</p>
    <button type="button" className={primaryButton} onClick={()=>{setStatusMessage("");setIsLoading(true);reloadWorkspace(n=>n+1);}}>Reintentar carga</button>
    <button type="button" className={compactButton} onClick={onExample}>Ver ejemplo con dos puestos</button>
  </section>;
  if (isLoading) return <ToolOpening />;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-2.5 pb-5 [color-scheme:light_dark] [overflow-wrap:anywhere]">
      {statusMessage&&<div className={statusMessage==="Guardado"?"sr-only":"rounded-xl border border-border bg-card px-3 py-2"}>
        <p role="status" className="text-xs font-semibold text-muted-foreground">{statusMessage}</p>
        {(canRetry||conflict)&&<div className="mt-1 flex flex-wrap gap-2">
          {canRetry&&<button type="button" className={compactButton} disabled={isSaving} onClick={()=>saveData(offers,concepts,groups)}>Reintentar guardado</button>}
          <button type="button" className={compactButton} onClick={downloadDraft}>Descargar borrador</button>
          {conflict&&<button type="button" className={compactButton} onClick={()=>{
            if(confirm("¿Abrir la versión de la nube y quitar el borrador local?")){
              try{if(!unsynced.current||sessionStorage.getItem(localKey)===unsynced.current)sessionStorage.removeItem(localKey);}catch{}
              unsynced.current=null;window.location.reload();
            }
          }}>Recargar desde la nube</button>}
        </div>}
      </div>}

      <nav aria-label="Comparador" className={`z-30 grid grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs ${activeTab==="comparison"?"relative sm:sticky sm:top-[var(--app-header-height)]":"sticky top-[var(--app-header-height)]"}`}>
        {([{id:"offers_crud",label:"Mis ofertas",Icon:BriefcaseBusiness},{id:"comparison",label:"Comparar",Icon:ArrowLeftRight},{id:"settings",label:"Configuración",Icon:SlidersHorizontal}] as const).map(({id,label,Icon})=>(
          <button type="button" key={id} onClick={()=>go(id)} aria-current={activeTab===id?"page":undefined} className={`min-h-11 rounded-lg px-1 py-1 text-[11px] sm:text-sm font-bold flex flex-col sm:flex-row gap-0.5 sm:gap-2 items-center justify-center ${activeTab===id?"bg-primary/10 text-primary":"text-muted-foreground hover:bg-muted"}`}>
            <Icon size={15} aria-hidden="true"/>{label}
          </button>
        ))}
      </nav>

      {sandbox&&<DecisionExampleBanner onExit={()=>{if(allowLeavingPreview())onExit();}}/>}
      {activeTab==="comparison"&&<OfferComparison offers={offers} results={evaluationResults}
        groups={groups} concepts={concepts} fuel={fuel} mealSaving={mealSaving} formatValue={formatValue}
        decisionGates={gates}
        aId={offerIdA} bId={offerIdB} onA={setOfferIdA} onB={setOfferIdB}
        onSwap={()=>{setOfferIdA(offerIdB);setOfferIdB(offerIdA);}}
        onAdd={mutationsBlocked?undefined:()=>handleOpenOfferModal()}/>}

      {activeTab==="offers_crud"&&<section aria-label="Mis ofertas" className="space-y-4">
        <div className="flex items-center justify-between gap-3 px-1 pt-2">
          <div><h2 className="text-xl font-black tracking-tight">Mis ofertas</h2><p className="text-xs text-muted-foreground">{offers.length} {offers.length===1?"puesto":"puestos"}</p></div>
          <button type="button" onClick={()=>handleOpenOfferModal()} disabled={mutationsBlocked} className={primaryButton+" shrink-0 gap-1.5 px-4"}><Plus size={16} aria-hidden="true"/> Nueva oferta</button>
        </div>
        {!offers.length&&<div className="grid justify-items-center gap-2 rounded-2xl border border-dashed border-border bg-card p-6 text-center">
          <BriefcaseBusiness aria-hidden="true" size={24} className="text-primary"/><p className="text-sm font-bold">Todavía no hay ofertas.</p>
          <p className="text-xs text-muted-foreground">Empieza por tu puesto actual o por una oferta nueva.</p>
          {!sandbox&&<button type="button" className={compactButton} disabled={isSaving||canRetry||conflict} onClick={onExample}>Ver ejemplo con dos puestos</button>}
        </div>}
        {!currentOffer&&<section aria-label="Puesto de referencia pendiente" className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-2.5">
          <div><h3 className="text-sm font-bold">Falta tu puesto actual</h3><p className="text-xs text-muted-foreground">Es la referencia para calcular qué salario de cada oferta mejora tus puntos.</p></div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={primaryButton+" flex-1"} disabled={mutationsBlocked} onClick={registerReference}>Registrar puesto actual</button>
            {previewExample&&<button type="button" className={compactButton+" flex-1"} disabled={mutationsBlocked||canRetry} onClick={()=>addExample(false)}>Añadir puesto actual de ejemplo</button>}
          </div>
        </section>}
        {previewExample&&<div className="flex flex-wrap gap-1.5">
          {!offers.some(o=>o.id===PREVIEW_CANDIDATE_ID)&&<button type="button" className={compactButton+" flex-1"} disabled={mutationsBlocked||canRetry} onClick={()=>addExample(true)}>Añadir candidatura de ejemplo</button>}
          {currentOffer&&<button type="button" className={compactButton+" flex-1"} disabled={mutationsBlocked||canRetry} onClick={onFreshExample}>Ver ejemplo aislado</button>}
        </div>}
        {offers.length>0&&<div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-muted/50 p-1" aria-label="Filtrar candidaturas">
          {([{id:"active",label:"Activas",count:offers.length-closedCount},{id:"closed",label:"Cerradas",count:closedCount},{id:"all",label:"Todas",count:offers.length},{id:"activity",label:"Actividad",count:activities.length}] as const).map(f=><button type="button" key={f.id} onClick={()=>setOfferFilter(f.id)} aria-pressed={offerFilter===f.id} className="min-h-10 rounded-lg px-0.5 text-[11px] sm:text-xs font-bold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-2xs">{f.label} <span className="ml-0.5 tabular-nums">{f.count}</span></button>)}
        </div>}
        {offerFilter!=="activity"&&offers.length>0&&visibleResults.length===0&&<p className="rounded-xl border border-dashed border-border px-3 py-5 text-center text-sm text-muted-foreground">No hay candidaturas {offerFilter==="closed"?"cerradas":"activas"}.</p>}
        {offerFilter==="activity"?<section aria-label="Actividad de todas las candidaturas" className="rounded-xl border border-border bg-card p-3">
          {activities.length===0?<p className="py-4 text-center text-sm text-muted-foreground">Aún no has registrado actividad.</p>:<ol className="relative space-y-0.5 before:absolute before:left-[13px] before:top-4 before:bottom-4 before:w-px before:bg-border">
            {activities.map(({offer,event,index})=><li key={offer.id+":"+index} className="relative flex items-start gap-2 py-1.5">
              <ActivityMarker status={event.status}/>
              <button type="button" onClick={()=>setOfferDetailId(offer.id)} className="min-w-0 flex-1 space-y-0.5 rounded-lg border border-border/70 bg-card px-2.5 py-2 text-left hover:bg-muted/40">
                <div className="flex flex-wrap items-baseline justify-between gap-1"><strong className="text-xs font-bold">{applicationStageLabel(event.status)}</strong><time className="text-[11px] tabular-nums text-muted-foreground" dateTime={event.date}>{event.date.split("-").reverse().join("/")}</time></div>
                <p className="text-xs font-semibold text-primary break-words">{offer.company} · {offer.title}</p>
                {event.note&&<p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{event.note}</p>}
              </button>
            </li>)}
          </ol>}
        </section>:<div className="grid items-start grid-cols-1 gap-3 md:grid-cols-2">
          {visibleResults.map(result=>{
            const offer=offers.find(o=>o.id===result.offerId);
            if(!offer)return null;
            return <article key={offer.id} className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
              <div className="flex items-start gap-3 px-3.5 py-3.5">
                <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><BriefcaseBusiness size={17} aria-hidden="true"/></div>
                <div className="min-w-0 flex-1">
                  {offer.isCurrent&&<p className="mb-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Puesto actual</p>}
                  <h3 className="break-words text-sm font-black leading-snug">{offer.title}</h3>
                  <p className="mt-1 break-words text-xs text-muted-foreground">{offer.company}</p>
                  {!offer.isCurrent&&<div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1"><StagePill offer={offer} onClick={mutationsBlocked?undefined:()=>handleOpenOfferModal(offer,"application")}/>{latestApplicationEvent(offer)&&<time dateTime={latestApplicationEvent(offer)!.date} className="text-[10px] text-muted-foreground">{latestApplicationEvent(offer)!.date.split("-").reverse().join("/")}</time>}</div>}
                </div>
                <div className="max-w-[34%] shrink-0 text-right">
                  {result.missingRequired||result.missingOptional?<ProvisionalScore result={result}/>:<ScoreLabel result={result}/>}
                </div>
              </div>
              <div className="px-3.5 pb-3"><TotalScoreBar result={result}/></div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-stretch border-t border-border/70">
                <button type="button" aria-haspopup="dialog" onClick={()=>setOfferDetailId(offer.id)} className="flex min-h-11 items-center gap-2 px-3.5 text-left text-xs font-bold text-primary hover:bg-muted/50">
                  Ver detalle <ChevronRight size={14} aria-hidden="true"/>
                </button>
                {result.missingRequired>0?<span className="flex items-center gap-1 self-center px-2 text-[11px] leading-tight text-muted-foreground" title={pendingScoreText(result.missingRequired)}>
                  <Clock3 size={12} aria-hidden="true" className="shrink-0 text-amber-700 dark:text-amber-400"/>
                  <span aria-hidden="true" className="tabular-nums">{result.missingRequired} {result.missingRequired===1?"pendiente":"pendientes"}</span>
                  <span className="sr-only">{pendingScoreText(result.missingRequired)}</span>
                </span>:<span aria-hidden="true"/>}
                <button type="button" disabled={mutationsBlocked} onClick={()=>handleOpenOfferModal(offer)} className="flex min-h-11 items-center gap-1.5 border-l border-border/70 px-4 text-xs font-bold text-muted-foreground hover:bg-muted/50 disabled:opacity-40"><Pencil size={14} aria-hidden="true"/> Editar</button>
              </div>
            </article>;
          })}
        </div>}
      </section>}

      {selectedDetail&&selectedResult&&detailGateResult&&<OfferDetail key={selectedDetail.id} offer={selectedDetail}
        reference={currentOffer} result={selectedResult} modality={formatModalityText(selectedDetail,true)} gateResult={detailGateResult} gates={gates}
        model={draftModel} formatValue={formatValue} formatCurrency={formatCurrency} blocked={mutationsBlocked}
        onClose={()=>setOfferDetailId("")} onCompare={()=>compareFrom(selectedDetail)}
        onEdit={section=>{setOfferDetailId("");handleOpenOfferModal(selectedDetail,section);}}
        onActivity={()=>{setOfferDetailId("");handleOpenOfferModal(selectedDetail,"application",true);}}
        onCloseProcess={entry=>handleCloseProcess(selectedDetail,entry)}
        onDelete={()=>handleDeleteOffer(selectedDetail.id)} onReferenceNeeded={registerReference}
        onExampleReference={previewExample&&!currentOffer&&!canRetry?()=>addExample(false):undefined}/>}

      {activeTab==="settings"&&<section aria-label="Configuración de la plantilla" className="space-y-3">
        <h2 className="px-1 pt-2 text-xl font-black tracking-tight">Configuración</h2>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-haspopup="dialog" disabled={mutationsBlocked} onClick={()=>setShowGroupWeights(true)} className="grid min-w-0 content-start gap-1.5 rounded-xl border border-border bg-card p-2.5 text-left hover:bg-muted/50 disabled:opacity-40">
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold sm:text-sm"><SlidersHorizontal aria-hidden="true" className="shrink-0 text-primary" size={16}/> Pesos de grupos</span>
            <SegmentStrip label="Reparto de la nota base" parts={weightSegments}/>
          </button>
          <button type="button" aria-haspopup="dialog" disabled={mutationsBlocked} onClick={()=>setShowDecisionGates(true)} className="grid min-w-0 content-start gap-1.5 rounded-xl border border-border bg-card p-2.5 text-left hover:bg-muted/50 disabled:opacity-40">
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold sm:text-sm"><ClipboardCheck aria-hidden="true" className="shrink-0 text-primary" size={16}/> Imprescindibles</span>
            <span className="text-[11px] text-muted-foreground">{activeGates===0?"Sin mínimos":activeGates===1?"1 mínimo activo":`${activeGates} mínimos activos`}</span>
          </button>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="flex items-center gap-2 text-sm font-black"><Layers size={16} aria-hidden="true" className="text-primary"/> Grupos y conceptos</h3>
            <button type="button" disabled={mutationsBlocked} onClick={()=>handleOpenGroupModal()} className={compactButton+" shrink-0"}>+ Grupo</button>
          </div>
          {groups.map((group,index)=>{
            const open=collapsedSettingsGroups[group.id]===false;
            const list=concepts.filter(c=>c.groupId===group.id);
            const limit=weights.find(w=>w.group.id===group.id);
            return <Fold key={group.id} label={group.name} meta={<span className="flex items-center gap-1.5"><i className={`size-2 shrink-0 rounded-sm ${groupTone(index)}`} aria-hidden="true"/>{pointsText(limit?.baseMax??0)} %</span>}
              expanded={open} onToggle={()=>toggleSettingsGroupCollapse(group.id)}>
              <div className="space-y-2">
                {list.length>0?<ul className="divide-y divide-border/70 rounded-lg border border-border/70 bg-card">
                  {list.map(c=><li key={c.id}>
                    <button type="button" aria-label={`Editar datos de ${c.name}`} aria-haspopup="dialog" disabled={mutationsBlocked} onClick={()=>handleOpenConceptModal(c)} className="flex min-h-12 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted/50 disabled:opacity-40">
                      <span className="min-w-0 flex-1 break-words text-sm font-semibold">{c.name}
                        {markedGates.has(c.id)&&<span className="block text-[11px] font-semibold text-primary">Imprescindible</span>}
                      </span>
                      <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-bold text-primary">{c.optional?"+":""}{pointsText(limit?.criteria.find(x=>x.concept.id===c.id)?.maxPoints??0)} pt</span>
                      <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
                    </button>
                  </li>)}
                </ul>:<p className="px-2 py-1 text-xs text-muted-foreground">Todavía no hay conceptos.</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={compactButton+" text-primary"} disabled={mutationsBlocked} onClick={()=>handleOpenConceptModal(undefined,group.id)}>+ Concepto</button>
                  <button type="button" className={compactButton} disabled={mutationsBlocked} onClick={()=>handleOpenGroupModal(group)}>Editar grupo</button>
                </div>
              </div>
            </Fold>;
          })}
        </div>
        <Fold label="Otros ajustes">
          <div className="space-y-2">
            <div className="divide-y divide-border/70 rounded-lg border border-border/70 bg-card">
              <button type="button" aria-haspopup="dialog" disabled={mutationsBlocked} onClick={()=>setShowFuelSettings(true)} className="flex min-h-11 w-full items-center gap-2 px-2.5 py-2 text-left text-xs font-bold disabled:opacity-50">
                <Fuel size={15} aria-hidden="true" className="shrink-0 text-primary"/>
                <span className="min-w-0 flex-1">Combustible</span><span className="text-right text-[11px] font-normal text-muted-foreground">{fuelSummary(fuel)}</span><ChevronRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
              </button>
              <button type="button" aria-haspopup="dialog" disabled={mutationsBlocked} onClick={()=>setShowMealSettings(true)} className="flex min-h-11 w-full items-center gap-2 px-2.5 py-2 text-left text-xs font-bold disabled:opacity-50">
                <Utensils size={15} aria-hidden="true" className="shrink-0 text-primary"/>
                <span className="min-w-0 flex-1">Ahorro por comida</span><span className="text-right text-[11px] font-normal text-muted-foreground">{pointsText(mealSaving)} €/comida</span>
                <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
              </button>
              <button type="button" aria-haspopup="dialog" disabled={mutationsBlocked} onClick={()=>setShowSalaryEstimation(true)} className="flex min-h-11 w-full items-center gap-2 px-2.5 py-2 text-left text-xs font-bold disabled:opacity-50">
                <Gauge size={15} aria-hidden="true" className="shrink-0 text-primary"/>
                <span className="min-w-0 flex-1">Estimación de pendientes</span><span className="shrink-0 whitespace-nowrap text-right text-[11px] font-normal tabular-nums text-muted-foreground">{pendingEstimationPercent} %</span>
                <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
              </button>
            </div>
            <DecisionProfileControls groups={groups} disabled={mutationsBlocked} onSelect={next=>{
              const ids=["g_direct","g_flexibility","g_role","g_environment"];
              if(groups.some(g=>g.weightLocked&&g.weight!==next[ids.indexOf(g.id)])){
                setStatusMessage("Desbloquea los grupos que cambiarían al aplicar este reparto.");return;
              }
              void saveData(offers,concepts,groups.map(g=>({...g,weight:next[ids.indexOf(g.id)]})));
            }}/>
          </div>
        </Fold>
      </section>}

      {/* MODAL: EDIT / ADD OFFER WITH CAR COMMUTE CALCULATOR                       */}
      {showOfferModal&&<Editor title={editingOffer?"Editar oferta":"Nueva oferta"} onClose={()=>setShowOfferModal(false)}
        scrollKey={offerSection} navigation={<OfferFormNavigation active={offerSection} onSelect={section=>{setOfferSection(section);setInvalidOfferField("");}}/>}
        footer={<><button type="button" onClick={()=>setShowOfferModal(false)} className={compactButton+" flex-1 sm:flex-none"}>Cancelar</button>
          <button type="button" onClick={handleSaveOffer} className={primaryButton+" flex-1 sm:flex-none"}>Guardar oferta</button></>}>
            {offerError&&<p role="alert" className="rounded-lg border border-rose-500/30 bg-card px-3 py-2 text-sm font-bold text-rose-700 dark:text-rose-400">{offerError}</p>}
            <div id="offer-step-position" hidden={offerSection!=="position"} className="space-y-2">
              <section aria-label="Puesto y empresa" className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card">
                <div className="space-y-2.5 px-2.5 py-3 sm:px-3">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <h3 className="text-sm font-black">Puesto y empresa</h3>
                    <span className="text-[11px] text-muted-foreground">* Obligatorio</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="col-span-2 block min-w-0 space-y-1 text-xs font-bold">Título del puesto *
                      <input aria-label="Título del puesto" aria-required="true" className={inputStyle} placeholder="Ej. Product Owner" value={offerTitle} onChange={e=>{setOfferTitle(e.target.value);setOfferError("");setInvalidOfferField("");}}/>
                    </label>
                    <label className="block min-w-0 space-y-1 text-xs font-bold">Empresa *
                      <input aria-label="Empresa" aria-required="true" className={inputStyle} placeholder="Nombre" value={offerCompany} onChange={e=>{setOfferCompany(e.target.value);setOfferError("");setInvalidOfferField("");}}/>
                    </label>
                    <label className="block min-w-0 space-y-1 text-xs font-bold">Ciudad o sede
                      <input className={inputStyle} placeholder="Opcional" value={offerLocation} onChange={e=>setOfferLocation(e.target.value)}/>
                    </label>
                  </div>
                </div>
                <label className="flex min-h-11 items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold sm:px-3">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={offerIsCurrent} onChange={e=>setOfferIsCurrent(e.target.checked)}/> Es mi puesto actual
                </label>
                <div className="px-2.5 sm:px-3">
                  <Fold label="Calendario laboral" bare quiet icon={CalendarDays}
                    meta={calendar.days!==null?`${calendar.estimatedDays?"≈ ":""}${pointsText(calendar.days)} días/año`:calendar.hours!==null?`${pointsText(calendar.hours)} h/año`:"Opcional"}>
                    <WorkCalendarFields hours={offerAnnualHours} days={offerAnnualDays} dailyHours={offerDailyHours} calendar={calendar}
                      onDailyHours={v=>{setOfferDailyHours(v);setOfferError("");setInvalidOfferField("");}}
                      onHours={v=>{setOfferAnnualHours(v);setOfferError("");setInvalidOfferField("");}} onDays={v=>{setOfferAnnualDays(v);setOfferError("");setInvalidOfferField("");}}/>
                  </Fold>
                </div>
              </section>
                <button type="button" className="ml-auto flex min-h-11 items-center gap-2 rounded-lg px-2 text-xs font-bold text-primary hover:bg-primary/8"
                  onClick={()=>{setOfferSection("evaluation");setInvalidOfferField("");document.getElementById("offer-tab-evaluation")?.focus({preventScroll:true});}}>Ir a evaluación <ChevronRight size={16} aria-hidden="true"/></button>
            </div>
            <div id="offer-step-application" hidden={offerSection!=="application"} className="space-y-2">
              <OpportunityFields draft={applicationDraft} onChange={patch=>{setApplicationDraft(d=>({...d,...patch}));setOfferError("");}} isCurrent={offerIsCurrent}/>
              {offerSection==="application"&&!offerIsCurrent&&<div className="rounded-xl border border-border bg-card p-3 space-y-1">
                <h3 className="text-sm font-bold">Estimación con los datos introducidos</h3>
                <p className="text-xs font-semibold text-primary">{pointsText(draftBounds.low)}–{pointsText(draftBounds.high)} / {pointsText(draftBounds.total)} pt · {draftBounds.coverage}% evaluado</p>
                <p className="text-[11px] text-muted-foreground">Los datos desconocidos no se inventan; cada criterio pendiente puede sumar desde cero hasta su máximo.</p>
              </div>}
            </div>
            <div id="offer-step-evaluation" hidden={offerSection!=="evaluation"} className="space-y-2">
              <OfferFormProgress total={evaluationTotals.eligible} ready={evaluationTotals.ready}/>
              {offerEvaluationGroups.length>0&&<div role="group" aria-label="Grupos de evaluación" className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card">
              {offerEvaluationGroups.map(({group,criteria,eligible,ready})=><OfferFormGroup key={group.id} id={group.id} label={group.name} total={eligible} ready={ready}>
                  <div className="space-y-2">{criteria.map(c=>{
                    const drivesWork=c.id===intakeOwners.work,drivesCar=c.id===intakeOwners.car;
                    const measured=offerValues[c.id],source=conceptSource(c);
                    const routeTitle=drivesCar&&(c.id==="c_commute"||c.name==="Trayecto al trabajo");
                    const title=mealLabel(c);
                    const climate=c.id===TEAM_CLIMATE&&c.scoreMode==="personal";
                    const roleLevels=careerLevels(c);
                    const careerEvidenceKey=`career_evidence_${c.id}`;
                    const careerEvidenceKnown=typeof offerValues[careerEvidenceKey]==="number"&&offerValues[careerEvidenceKey]===offerPersonalScores[c.id];
                    const unit=conceptUnitText(c);
                    return <section aria-label={title} key={c.id} className="min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card">
                    <div className="flex flex-wrap items-baseline gap-1.5 border-b border-border/60 bg-muted/35 px-2.5 py-2"><h3 className="min-w-0 break-words text-[13px] font-bold">{title}</h3>{c.optional&&<span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">Extra</span>}{climate&&<span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${offerIsCurrent?"bg-blue-500/10 text-primary":"bg-amber-500/10 text-amber-800 dark:text-amber-400"}`}>{climateObservation(offerIsCurrent)}</span>}</div>

                    <div className="space-y-2 px-2.5 py-2">
                    {drivesWork&&workPatternFields}
                    {c.id==="c_team_direct"&&!roleLevels&&teamConfirmation}
                    {isMealBenefit(c)?<Fold label="Editar ayuda de comida" quiet bare meta={(()=>{
                      const kind=mealBenefit(mealOffer,c,mealSaving).kind;return kind===null?undefined:mealTypes[kind];
                    })()}>
                      {renderMealFields(c)}
                    </Fold>:c.scoreMode!=="personal"&&(source!=="value"?
                      (!drivesCar&&<p className="rounded-lg bg-muted p-2 text-xs">Dato de la ruta: <strong>{formatValue(c,routeValue(c))}</strong></p>):
                      c.id==="c_telework"?null:
                      isFixedSalaryConcept(c)?<SalaryFields concept={c} draft={salaryDraft} onChange={updateSalaryDraft}/>:isMonetaryBonus(c)?<BonusFields mode={offerBonusMode} unit={c.unit==="EUR_MONTH"?"EUR_MONTH":"EUR_YEAR"}
                        unitAmountLabel={c.unit==="EUR_MONTH"?"Bonus (€/mes)":"Bonus (€/año)"}
                        amount={typeof measured==="number"?String(measured):""} percent={offerBonusPercent}
                        equivalent={draftBonusAmount===null?null:formatCurrency(draftBonusAmount)}
                        onMode={mode=>{setOfferBonusMode(mode);setOfferError("");setInvalidOfferField("");}}
                        onPercent={value=>{setOfferBonusPercent(value);setOfferError("");setInvalidOfferField("");}}
                        onAmount={value=>{
                          setOfferError("");setInvalidOfferField("");
                          setOfferValues(previous=>{const next={...previous};if(value==="")delete next[c.id];else next[c.id]=Number(value);return next;});
                        }}/>:c.unit==="SCORE_10"?<RatingScale label="Valor (0 a 10)" accessibleLabel={`Dato de ${c.name}`}
                        value={typeof measured==="number"?measured:undefined}
                        onChange={value=>setOfferValues(previous=>{const next={...previous};if(value===undefined)delete next[c.id];else next[c.id]=value;return next;})}/>:
                      c.unit==="BOOLEAN"?<YesNo label={c.name} value={measured===undefined?undefined:!!measured} onChange={value=>{
                        setOfferValues(previous=>{const next={...previous};if(value===undefined)delete next[c.id];else next[c.id]=value;return next;});
                      }}/>:
                      (c.unit==="DAYS_YEAR"||c.unit==="DAYS_WEEK")?<NumberStepper label={c.name} unit={unit} max={c.unit==="DAYS_WEEK"?7:366}
                        value={typeof measured==="number"?String(measured):""} onChange={value=>{
                          setOfferValues(previous=>{const next={...previous};if(value==="")delete next[c.id];else next[c.id]=Number(value);return next;});
                        }}/>:<label className="block min-w-0 space-y-1 text-xs font-bold">
                        {unit&&<span className="text-xs font-normal text-muted-foreground">{unit}</span>}
                        <input aria-label={c.name} className={inputStyle} type="number" inputMode="decimal" step="any" value={typeof measured==="number"?measured:""} onChange={e=>{
                          const v=e.target.value;setOfferValues(previous=>{const next={...previous};if(v==="")delete next[c.id];else next[c.id]=Number(v);return next});
                        }}/>
                      </label>)}
                    {drivesCar&&renderRouteFields(!routeTitle)}
                    {c.id===ALIGNMENT_ID&&<div className="flex flex-wrap gap-1 text-[11px] font-semibold">
                      <span className="rounded-md bg-primary/10 px-2 py-1 text-primary">Liderar un equipo</span>
                      <span className="rounded-md bg-primary/10 px-2 py-1 text-primary">Digital · Datos, IA y automatización</span>
                    </div>}
                    {climate&&<p className="text-xs text-muted-foreground">{offerIsCurrent?"Piensa si disfrutas trabajando con el equipo: confianza, cercanía y ayuda mutua.":"Puntúa según lo que hayas visto o te hayan contado. Sin señales suficientes, déjalo pendiente."}</p>}
                    {(c.id==="c_commute"?draftRemote<5:!!c.scoreMode&&c.scoreMode!=="objective")&&<>
                      {roleLevels?<CareerEvidenceField name={c.name} levels={roleLevels} value={offerPersonalScores[c.id]} confirmed={careerEvidenceKnown} onChange={level=>{
                        setOfferPersonalScores(previous=>{const next={...previous};if(!level)delete next[c.id];else next[c.id]=level.score;return next;});
                        setOfferValues(previous=>{
                          const next={...previous};
                          if(level)next[careerEvidenceKey]=level.score;else delete next[careerEvidenceKey];
                          if(c.id==="c_team_direct"){if(level?.direct===undefined)delete next[DIRECT_REPORTS_CONFIRMED];else next[DIRECT_REPORTS_CONFIRMED]=level.direct;}
                          return next;
                        });
                      }}/>:<RatingScale label={c.id==="c_commute"?"¿Qué tal llevas este trayecto? (10 = muy llevadero)":"Mi valoración"} accessibleLabel={`Mi valoración de ${c.name}`}
                        anchors={climate?climateAnchors:undefined} value={offerPersonalScores[c.id]} onChange={value=>setOfferPersonalScores(previous=>{const next={...previous};if(value===undefined)delete next[c.id];else next[c.id]=value;return next;})}/>}
                      {c.id==="c_commute"&&c.scoreMode!=="both"&&c.scoreMode!=="personal"&&<p className="text-xs text-muted-foreground">La valoración se guarda. Para que cuente, elige «Ambos» en la configuración del trayecto.</p>}
                    </>}
                    {isTrainingAccess(c)&&<label className="block min-w-0 space-y-1 text-xs font-bold">
                      Presupuesto anual de formación <span className="font-normal text-muted-foreground">(opcional)</span>
                      <input aria-label="Presupuesto anual de formación" className={inputStyle} type="number" min={0} max={1e6} step="any" inputMode="decimal" placeholder="€ al año, si lo sabes"
                        value={typeof measured==="number"?measured:""} onChange={e=>{
                          const amount=e.currentTarget.value===""?undefined:e.currentTarget.valueAsNumber;
                          setOfferValues(previous=>{const next={...previous};if(amount===undefined)delete next[c.id];else next[c.id]=amount;return next;});
                          setOfferError("");setInvalidOfferField("");
                        }}/>
                    </label>}
                    {c.id===ALIGNMENT_ID&&offerConceptNotes.c_growth&&!offerConceptNotes[c.id]&&<p className="text-xs text-muted-foreground">Comentario anterior: {offerConceptNotes.c_growth}</p>}
                    <Fold label={c.description&&!roleLevels?"Guía y comentario":"Comentario"} meta={offerConceptNotes[c.id]?"Añadido":undefined} quiet bare icon={MessageSquare}>
                      {c.description&&!roleLevels&&<p className="mb-2 text-xs text-muted-foreground">{c.description}</p>}
                      {climate&&!offerIsCurrent&&<p className="mb-2 text-xs text-muted-foreground">En entrevista: «¿Cómo se ayuda el equipo cuando alguien se atasca?»</p>}
                      <label className="block space-y-1"><span className="sr-only">Comentario</span>
                      <input className={inputStyle} placeholder={climate?"¿En qué te basas?":undefined} value={offerConceptNotes[c.id]??""} onChange={e=>setOfferConceptNotes(old=>({...old,[c.id]:e.target.value}))}/>
                      </label>
                    </Fold>
                    </div>
                  </section>;})}</div>
                  {group.id===equityGroup&&<div className="space-y-2">{fallbackMeal}{equityEditor}</div>}
                </OfferFormGroup>)}
              </div>}
            {!equityGroup&&<Fold label="Beneficios" name="offer-editor"><div className="space-y-2">{fallbackMeal}{equityEditor}</div></Fold>}
            {(!intakeOwners.work||!intakeOwners.car)&&<Fold label={!intakeOwners.work?"Modalidad y trayecto":"Trayecto al trabajo"} name="offer-editor" meta="Datos de la oferta">
              <div className="space-y-2">{!intakeOwners.work&&workPatternFields}{!intakeOwners.car&&renderRouteFields(!intakeOwners.work)}</div>
            </Fold>}
            {!concepts.some(c=>c.id==="c_team_direct")&&teamConfirmation&&<Fold label="Equipo directo" name="offer-editor">{teamConfirmation}</Fold>}
            <Fold label="Notas de la oferta" name="offer-editor" quiet icon={MessageSquare}>
                <textarea aria-label="Notas de la oferta" className={inputStyle} rows={3} value={offerNotes} onChange={e=>setOfferNotes(e.target.value)} />
              </Fold>
            </div>
      </Editor>}

      {/* MODAL: ADD / EDIT GROUP                                                  */}
      {activeTab==="settings"&&showDecisionGates&&<DecisionGatesEditor gates={gates} concepts={concepts} onClose={()=>setShowDecisionGates(false)}
        onSave={next=>{void saveData(offers,concepts,groups,fuel,next);setShowDecisionGates(false);}}/>}
      {showMealSettings&&<MealSettingsEditor saving={mealSaving} onClose={()=>setShowMealSettings(false)}
        onSave={next=>{void saveData(offers,concepts,groups,fuel,gates,next);setShowMealSettings(false);}}/>}
      {showSalaryEstimation&&<SalaryEstimationEditor percent={pendingEstimationPercent} onClose={()=>setShowSalaryEstimation(false)}
        onSave={next=>{void saveData(offers,concepts,groups,fuel,gates,mealSaving,next);setShowSalaryEstimation(false);}}/>}
      {showFuelSettings&&<FuelSettingsEditor fuel={fuel} onClose={()=>setShowFuelSettings(false)}
        onSave={next=>{saveData(offers,concepts,groups,next);setShowFuelSettings(false);}}/>}
      {showGroupWeights&&<GroupWeightsMixer groups={groups} concepts={concepts}
        onClose={()=>setShowGroupWeights(false)}
        onSave={next=>{saveData(offers,concepts,next);setShowGroupWeights(false);}}/>}

      {showGroupModal&&<Editor title={editingGroup?"Editar grupo":"Nuevo grupo"} onClose={()=>setShowGroupModal(false)} footer={<><button type="button" onClick={()=>setShowGroupModal(false)} className={compactButton+" flex-1 sm:flex-none"}>Cancelar</button>
          <button type="button" onClick={handleSaveGroup} className={primaryButton+" flex-1 sm:flex-none"}>Guardar grupo</button></>}>
            {groupError&&<p role="alert" className={errorNotice}>{groupError}</p>}
            <label className="block space-y-1">Nombre del grupo *
              <input className={inputStyle} placeholder="Ej. Bienestar" value={groupName}
                onChange={e=>{setGroupName(e.target.value);setGroupError("");}}/>
            </label>
            <label className="block space-y-1">Descripción (opcional)
              <input value={groupDescription} className={inputStyle} onChange={e=>setGroupDescription(e.target.value)}/>
            </label>
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">El porcentaje se ajusta junto a los demás en «Pesos de grupos».</p>
            {editingGroup&&<Fold label="Más opciones">
              <button type="button" className="mt-2 min-h-10 font-bold text-rose-600 dark:text-rose-400" onClick={()=>handleDeleteGroup(editingGroup.id)}>Eliminar grupo</button>
            </Fold>}
      </Editor>}

      {/* MODAL: ADD / EDIT CONCEPT                                                */}
      {showConceptModal&&<Editor scrollKey={conceptSection}
        title={editingConcept?(conceptSection==="data"?"Editar concepto":"Editar puntuación"):(conceptSection==="data"?"Nuevo concepto":"Puntuación del nuevo concepto")}
        onClose={()=>setShowConceptModal(false)}
        footer={<>
          {!editingConcept&&conceptSection==="points"
            ?<button type="button" onClick={()=>setConceptSection("data")} className={compactButton+" flex-1 sm:flex-none"}>Atrás</button>
            :<button type="button" onClick={()=>setShowConceptModal(false)} className={compactButton+" flex-1 sm:flex-none"}>Cancelar</button>}
          {!editingConcept&&conceptSection==="data"
            ?<button type="button" onClick={()=>{if(validateConceptData(makeConcept()))setConceptSection("points");}} className={primaryButton+" flex-1 sm:flex-none"}>Continuar a puntuación</button>
            :<button type="button" onClick={handleSaveConcept} className={primaryButton+" flex-1 sm:flex-none"}>{editingConcept&&conceptSection==="points"?"Guardar puntuación":"Guardar concepto"}</button>}
        </>}>
        {conceptError&&<p role="alert" className={errorNotice}>{conceptError}</p>}
        {editingConcept&&<div aria-label="Secciones del concepto" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {([{id:"data",label:"Concepto",Icon:Layers},{id:"points",label:"Puntuación",Icon:Gauge}] as const).map(({id,label,Icon})=><button type="button" key={id}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-xs font-bold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-2xs"
            aria-pressed={conceptSection===id} onClick={()=>{setConceptError("");setConceptSection(id);}}><Icon size={15} aria-hidden="true"/>{label}</button>)}
        </div>}
        {!editingConcept&&<p className="text-xs font-bold text-primary">Paso {conceptSection==="data"?"1 de 2 · Concepto":"2 de 2 · Puntuación"}</p>}
        {conceptSection==="data"?<>
          <section aria-label="Identificación" className="space-y-2 rounded-xl border border-border bg-muted/50 p-3">
            <h3 className="font-bold">1. Nombre y grupo</h3>
            <label className="block space-y-1">Nombre del concepto
              <input aria-label="Nombre del concepto" className={inputStyle} placeholder="Ej. Vacaciones" value={conceptName} onChange={e=>{setConceptName(e.target.value);setConceptError("");}}/>
            </label>
            <label className="block space-y-1">Grupo
              <select aria-label="Grupo del concepto" className={inputStyle} value={conceptGroupId} onChange={e=>{setConceptGroupId(e.target.value);setConceptError("");}}>
                {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          </section>
          <section aria-label="Qué se registra" className="rounded-xl border border-border bg-muted/50 p-3">
            <ScoringFields section="data" concept={makeConcept()} update={patch=>{setScoring(current=>({...current,...patch}));setConceptError("");}}/>
          </section>
          <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-2 text-sm font-bold">
            <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={conceptIsGate} onChange={event=>setConceptIsGate(event.target.checked)}/>
            <span>Imprescindible para cambiar<span className="block text-[11px] font-normal text-muted-foreground">El límite se ajusta en «Imprescindibles».</span></span>
          </label>
          <Fold label="Descripción" meta="Opcional">
            <input aria-label="Descripción del concepto" className={inputStyle} value={conceptDescription} onChange={e=>setConceptDescription(e.target.value)}/>
          </Fold>
          {editingConcept&&<Fold label="Más opciones">
            <button type="button" className="min-h-11 font-bold text-rose-600 dark:text-rose-400" onClick={()=>handleDeleteConcept(editingConcept.id)}>Eliminar concepto</button>
          </Fold>}
        </>:<>
          <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2">
            <p className="break-words font-black">{conceptName}</p>
            <p className="break-words text-xs text-muted-foreground">{groups.find(g=>g.id===conceptGroupId)?.name} · {scoreModeNames[scoring.scoreMode??"objective"]}</p>
          </div>
          <ScoringFields section="points" maxPoints={draftMaxPoints()} concept={makeConcept()} update={patch=>{setScoring(current=>({...current,...patch}));setConceptError("");}}/>
        </>}
      </Editor>}
    </div>
  );
}

