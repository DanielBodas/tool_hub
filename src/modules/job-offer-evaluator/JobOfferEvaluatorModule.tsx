"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { OfferComparison } from "./OfferComparison";
import { RatingScale } from "./RatingScale";
import { WorkCalendarFields, WorkPatternFields } from "./WorkPatternFields";
import { BriefcaseBusiness, SlidersHorizontal, ArrowLeftRight, Plus, Pencil, Gauge, Fuel } from "lucide-react";
import { FuelSettingsEditor } from "./FuelSettingsEditor";
import { GroupWeightsMixer } from "./GroupWeightsMixer";
import { Editor, Fold, compactButton, primaryButton } from "./OfferLayout";
import { PointsBreakdown, ScoreLabel, pointsText } from "./PointsBreakdown";
import { ScoringFields, conceptUnitText, inputStyle, scoreModeNames } from "./ScoringFields";
import { readAmount,remoteDaysPerWeek,savedRouteMinutes,routeDistance,routeMinutes } from "./decisionMetrics";
import {
  ConceptGroup,
  Concept,
  JobOffer,
  OfferStatus,
  WorkModality,
} from "./types";
import {
  DEFAULT_GROUPS,
  DEFAULT_CONCEPTS,
  DEFAULT_FUEL_SETTINGS,
  readFuelSettings,
  fuelSummary,
  type FuelSettings,
  evaluateJobOffers,
  annualFuelCost,
  offerInputOwners,
  normalizeOfferConcept,
  conceptSource,
  scoreScale,
  templateWeights,
} from "./initialData";

const errorNotice="sticky -top-3 z-10 rounded-lg border border-rose-500/30 bg-card px-3 py-2 text-sm font-bold text-rose-700 dark:text-rose-400";

type ActiveTab = "comparison" | "offers_crud" | "settings";

export function JobOfferEvaluatorModule() {
  const [groups, setGroups] = useState<ConceptGroup[]>(DEFAULT_GROUPS);
  const [concepts, setConcepts] = useState<Concept[]>(DEFAULT_CONCEPTS);
  const [offers, setOffers] = useState<JobOffer[]>([]);
  const [fuel,setFuel]=useState<FuelSettings>(DEFAULT_FUEL_SETTINGS);
  const [showFuelSettings,setShowFuelSettings]=useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("offers_crud");
  const [isLoading, setIsLoading] = useState<boolean>(true);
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
  const [editingOffer, setEditingOffer] = useState<JobOffer | null>(null);

  const [offerTitle, setOfferTitle] = useState<string>("");
  const [offerCompany, setOfferCompany] = useState<string>("");
  const [offerLocation, setOfferLocation] = useState<string>("");
  const [offerWorkModality, setOfferWorkModality] = useState<WorkModality>("hibrido");
  const [offerOfficeDays, setOfferOfficeDays] = useState<number>(3);
  const [offerAnnualHours, setOfferAnnualHours] = useState("");
  const [offerAnnualDays, setOfferAnnualDays] = useState("");
  const [offerIsCurrent, setOfferIsCurrent] = useState<boolean>(false);
  const [offerStatus, setOfferStatus] = useState<OfferStatus>("received");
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
  const localKey = "toolhub_job_offer_draft";
  const [canRetry, setCanRetry] = useState(false);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    let disposed = false;
    async function loadData() {
      let draft: {offers:JobOffer[];concepts:Concept[];groups:ConceptGroup[];fuel?:FuelSettings;revision:string|null} | null = null;
      try {
        const candidate=JSON.parse(localStorage.getItem(localKey)??"null");
        if(candidate&&Array.isArray(candidate.offers)&&Array.isArray(candidate.groups)&&Array.isArray(candidate.concepts)&&
          candidate.offers.every((o:JobOffer|null)=>o&&typeof o.id==="string"&&typeof o.title==="string"&&typeof o.company==="string"&&o.values&&typeof o.values==="object")&&
          candidate.groups.every((g:ConceptGroup|null)=>g&&typeof g.id==="string"&&typeof g.name==="string")&&
          candidate.concepts.every((c:Concept|null)=>c&&typeof c.id==="string")&&
          (candidate.revision===null||typeof candidate.revision==="string"))draft=candidate;
      } catch {}
      const applyWorkspace=(data:NonNullable<typeof draft>)=>{
        setOffers(data.offers);setConcepts(data.concepts.map(normalizeOfferConcept));setGroups(data.groups);setFuel(readFuelSettings(data.fuel));
      };
      try {
        const res=await fetch("/api/job-offer-evaluator",{cache:"no-store",signal:AbortSignal.timeout(12000)});
        if(!res.ok) throw Error("Workspace unavailable");
        const data=await res.json();
        if(disposed)return;
        revision.current=data.revision;
        setLoadBlocked(false);
        if(draft && draft.revision===data.revision){
          applyWorkspace({...draft,fuel:draft.fuel??data.fuel});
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
  }, [loadAttempt]);

  const mutationsBlocked=loadBlocked||conflict||isSaving;

  useEffect(()=>{
    if(!canRetry&&!isSaving&&!conflict)return;
    const warn=(event:BeforeUnloadEvent)=>{
      if(unsynced.current&&!hasBackup)event.preventDefault();
    };
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[canRetry,isSaving,conflict,hasBackup]);

  async function saveData(nextOffers:JobOffer[],nextConcepts:Concept[],nextGroups:ConceptGroup[],nextFuel:FuelSettings=fuel) {
    if(writing.current||conflict||loadBlocked)return;
    writing.current=true;setIsSaving(true);
    setOffers(nextOffers);setConcepts(nextConcepts);setGroups(nextGroups);setFuel(nextFuel);
    const snapshot={offers:nextOffers,concepts:nextConcepts,groups:nextGroups,fuel:nextFuel,revision:revision.current};
    unsynced.current=JSON.stringify(snapshot);
    let backedUp=false;
    try{localStorage.setItem(localKey,unsynced.current);backedUp=true;}catch{}
    setHasBackup(backedUp);
    setStatusMessage("Guardando…");
    try{
      const res=await fetch("/api/job-offer-evaluator",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"full_sync",...snapshot}),signal:AbortSignal.timeout(12000)});
      if(res.status===409){
        setConflict(true);setCanRetry(false);
        setStatusMessage("Otra pestaña guardó antes. Tus cambios no se han sobrescrito: descarga el borrador antes de descartarlo.");
        return;
      }
      if(!res.ok)throw Error(res.status===400||res.status===413?"invalid":"offline");
      const data=await res.json();revision.current=data.revision;
      try {if(localStorage.getItem(localKey)===unsynced.current)localStorage.removeItem(localKey);} catch {}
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
    try{raw??=localStorage.getItem(localKey);}catch{}
    if(!raw)return;
    const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="borrador-ofertas.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  const weights = useMemo(()=>templateWeights(concepts,groups),[concepts,groups]);
  const evaluationResults = useMemo(() => {
    return evaluateJobOffers(offers, concepts, groups,fuel);
  }, [offers, concepts, groups,fuel]);

  // Modality helper formatter
  const formatModalityText = (offer?: JobOffer) => {
    if (!offer) return "";
    const city = offer.location ? `${offer.location} • ` : "";
    if (offer.workModality === "remoto") return `${city}100% Remoto`;
    if (offer.workModality === "presencial") return `${city}100% Presencial (5d oficina)`;
    if (offer.workModality === "hibrido") {
      const office = 5-(remoteDaysPerWeek(offer)??2);
      const remote = Math.max(0, 5 - office);
      return `${city}Híbrido (${office}d oficina / ${remote}d teletrabajo)`;
    }
    return offer.location || "";
  };

  // Handle Offer Modal
  const handleOpenOfferModal = (offerToEdit?: JobOffer) => {
    setOfferError("");
    if (offerToEdit) {
      setEditingOffer(offerToEdit);
      setOfferTitle(offerToEdit.title);
      setOfferCompany(offerToEdit.company);
      setOfferLocation(offerToEdit.location || "");
      setOfferWorkModality(offerToEdit.workModality || "hibrido");
      setOfferOfficeDays(5-(remoteDaysPerWeek(offerToEdit)??2));
      setOfferAnnualHours(offerToEdit.annualWorkHours?.toString() ?? "");
      setOfferAnnualDays(offerToEdit.annualWorkDays?.toString() ?? "");
      setOfferIsCurrent(offerToEdit.isCurrent);
      setOfferStatus(offerToEdit.status);
      setOfferValues(offerToEdit.values || {});
      setOfferConceptNotes(offerToEdit.conceptNotes || {});
      setOfferCommuteKm(offerToEdit.commuteKmOneWay?.toString() ?? "");
      setOfferRouteMinutes(savedRouteMinutes(offerToEdit)?.toString()??"");
      setOfferPersonalScores(offerToEdit.personalScores ?? {});
      setOfferNotes(offerToEdit.notes ?? "");
    } else {
      setEditingOffer(null);
      setOfferTitle("");
      setOfferCompany("");
      setOfferLocation("Madrid");
      setOfferWorkModality("hibrido");
      setOfferOfficeDays(3);
      setOfferAnnualHours("");
      setOfferAnnualDays("");
      setOfferIsCurrent(offers.length === 0);
      setOfferStatus("received");
      setOfferValues({});
      setOfferPersonalScores({});
      setOfferNotes("");
      setOfferConceptNotes({});
      setOfferCommuteKm("");
      setOfferRouteMinutes("");
    }
    setShowOfferModal(true);
  };

  const handleModalityChange = (modality:WorkModality) => {
    setOfferWorkModality(modality);
    setOfferOfficeDays(modality==="remoto"?0:modality==="presencial"?5:offerOfficeDays>0&&offerOfficeDays<5?offerOfficeDays:3);
  };
  const draftRemote=offerWorkModality==="remoto"?5:offerWorkModality==="presencial"?0:5-offerOfficeDays;

  const offerValidationError=(message:string,field:string)=>{
    setOfferError(message);
    const input=Array.from(document.querySelectorAll<HTMLInputElement>("dialog[open] input")).find(e=>e.getAttribute("aria-label")===field);
    const folds:HTMLDetailsElement[]=[];
    for(let fold=input?.closest("details");fold;fold=fold.parentElement?.closest("details"))folds.unshift(fold);
    for(const fold of folds)fold.open=true;
    input?.focus();
    input?.scrollIntoView({block:"nearest"});
  };

  const handleSaveOffer = () => {
    if(!offerTitle.trim()||!offerCompany.trim()){
      offerValidationError("Introduce el título y la empresa.",!offerTitle.trim()?"Título del puesto":"Empresa");
      return;
    }
    const annualWorkHours=offerAnnualHours===""?undefined:readAmount(Number(offerAnnualHours),8760);
    const annualWorkDays=offerAnnualDays===""?undefined:readAmount(Number(offerAnnualDays),366);
    if(offerAnnualHours!==""&&!annualWorkHours){
      offerValidationError("Introduce horas válidas o deja el campo en blanco.","Horas de trabajo al año");return;
    }
    if(offerAnnualDays!==""&&(!annualWorkDays||!Number.isInteger(annualWorkDays))){
      offerValidationError("Introduce entre 1 y 366 días laborables o deja el campo en blanco.","Días trabajados al año");return;
    }
    if(draftRemote<5&&offerCommuteKm!==""&&(!Number.isFinite(Number(offerCommuteKm))||Number(offerCommuteKm)<0)){
      offerValidationError("Introduce una distancia válida o deja el campo en blanco.","Distancia de ida (km)");return;
    }
    if(draftRemote<5&&offerRouteMinutes!==""&&readAmount(Number(offerRouteMinutes),1440)===null){
      offerValidationError("Introduce el total de minutos de ida y vuelta (0 a 1440) o déjalo en blanco.","Minutos de ida y vuelta");return;
    }
    const routeMinutesToSave=offerRouteMinutes===""?undefined:(readAmount(Number(offerRouteMinutes),1440)??undefined);
    let updatedOffers = [...offers];

    if (offerIsCurrent) {
      updatedOffers = updatedOffers.map((o) => ({
        ...o,
        isCurrent: false,
        status: o.status === "current" ? ("received" as OfferStatus) : o.status,
      }));
    }

    // Keep the legacy saved value in sync, but never ask for it twice.
    const finalValues:Record<string,number|boolean>={...offerValues,c_telework:draftRemote};
    // Keep old snapshots and the default commute criterion readable in older versions.
    const legacyTime=concepts.find(c=>c.id==="c_commute");
    if(!legacyTime||conceptSource(legacyTime)==="commute_time"){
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
      workModality: offerWorkModality,
      officeDaysPerWeek:
        offerWorkModality === "remoto"
          ? 0
          : offerWorkModality === "presencial"
          ? 5
          : offerOfficeDays,
      isCurrent: offerIsCurrent,
      status: offerIsCurrent ? "current" : offerStatus==="current"?"received":offerStatus,
      values: finalValues,
      conceptNotes: offerConceptNotes,
      personalScores: offerPersonalScores,
      notes: offerNotes,
      createdAt: editingOffer?.createdAt ?? new Date().toISOString(),
      annualWorkHours: annualWorkHours ?? undefined,
      annualWorkDays: annualWorkDays ?? undefined,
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
    setShowOfferModal(false);
  };

  const handleDeleteOffer = (id: string) => {
    if (confirm("¿Eliminar esta oferta?")) {
      const updated = offers.filter((o) => o.id !== id);
      saveData(updated, concepts, groups);
    }
  };

  // Live estimated commute cost in modal
  const routeDraft = useMemo(() => {
    const values={...offerValues};
    delete values.c_commute;
    const tempOffer: JobOffer = {
      id: "temp",
      title: "",
      company: "",
      location: offerLocation,
      workModality: offerWorkModality,
      officeDaysPerWeek:
        offerWorkModality === "remoto"
          ? 0
          : offerWorkModality === "presencial"
          ? 5
          : offerOfficeDays,
      isCurrent: false,
      status: "received",
      values,
      annualWorkDays: readAmount(Number(offerAnnualDays), 366) ?? undefined,
      commuteKmOneWay: offerCommuteKm === "" ? undefined : Number(offerCommuteKm),
      commuteMinutesRoundTrip:offerRouteMinutes===""?undefined:Number(offerRouteMinutes),
    };
    return {fuel:annualFuelCost(tempOffer,fuel),minutes:routeMinutes(tempOffer),distance:routeDistance(tempOffer)};
  }, [
    offerLocation,
    offerWorkModality,
    offerOfficeDays,
    offerValues,
    offerAnnualDays,
    offerCommuteKm,
    offerRouteMinutes,
    fuel,
  ]);

  // Concept Modal Handlers
  const handleOpenConceptModal = (c?: Concept, groupId?: string, section:"data"|"points"="data") => {
    setConceptError("");
    setEditingConcept(c ?? null);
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
    if (next.scoreMode !== "personal" && (!Number.isFinite(zero)||!Number.isFinite(ten)||zero===ten)) {setConceptSection("points");return setConceptError("La escala debe tener dos valores distintos.");}
    if (!Number.isFinite(next.weight)||next.weight<0||next.weight>10||(next.personalWeight!==undefined&&(next.personalWeight<0||next.personalWeight>100))||(next.bonusPoints!==undefined&&(!Number.isFinite(next.bonusPoints)||next.bonusPoints<0||next.bonusPoints>20))) {setConceptSection("points");return setConceptError("Revisa el peso o los puntos extra.");}
    next.id = editingConcept?.id ?? `c_${crypto.randomUUID()}`;
    let nextOffers=offers;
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
    saveData(nextOffers, editingConcept ? concepts.map(c=>c.id===next.id?next:c) : [...concepts,next], groups);
    setCollapsedSettingsGroups({[next.groupId]:false});
    setShowConceptModal(false);
  };

  const handleDeleteConcept = (id: string) => {
    if (confirm("¿Eliminar este concepto de la lista de evaluación?")) {
      const updatedConcepts = concepts.filter((c) => c.id !== id);
      saveData(offers, updatedConcepts, groups);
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
  const carCostText=routeDraft.fuel===undefined?"pendiente de kilómetros":`${formatCurrency(routeDraft.fuel)}/año`;
  const workPatternFields=<WorkPatternFields modality={offerWorkModality} remote={draftRemote}
    onModality={handleModalityChange} onRemote={n=>setOfferOfficeDays(5-n)}/>;
  const renderRouteFields=(withTitle:boolean)=><div className="space-y-2 rounded-lg border border-border/70 bg-muted/45 px-2.5 py-2">
    {withTitle&&<p className="text-xs font-bold">Ruta al trabajo</p>}
    {draftRemote<5?<div className="grid grid-cols-2 gap-2">
      <label className="block min-w-0 space-y-1 text-xs font-bold">Distancia
        <span className="block text-[11px] font-normal text-muted-foreground">km de ida</span>
        <input aria-label="Distancia de ida (km)" className={inputStyle} type="number" inputMode="decimal" step="any" min={0} placeholder="Ej. 12" value={offerCommuteKm}
          onChange={event=>{setOfferCommuteKm(event.target.value);setOfferError("");}}/>
      </label>
      <label className="block min-w-0 space-y-1 text-xs font-bold">Tiempo
        <span className="block text-[11px] font-normal text-muted-foreground">min ida y vuelta</span>
        <input aria-label="Minutos de ida y vuelta" className={inputStyle} type="number" inputMode="decimal" step="any" min={0} max={1440} placeholder="Ej. 120" value={offerRouteMinutes}
          onChange={event=>{setOfferRouteMinutes(event.target.value);setOfferError("");}}/>
      </label>
    </div>:<p className="text-xs text-muted-foreground">Sin trayecto en un puesto 100 % remoto.</p>}
    <div className="rounded-md bg-primary/5 px-2 py-1.5">
      <p className="text-xs font-bold text-primary">Combustible estimado: {carCostText}</p>
      {draftRemote<5&&<p className="text-[11px] text-muted-foreground">Los km calculan el gasto. Los minutos puntúan aparte.</p>}
    </div>
  </div>;
  const routeValue=(c:Concept)=>{
    const source=conceptSource(c);
    if(source==="fuel")return routeDraft.fuel;
    if(source==="commute_time")return routeDraft.minutes??undefined;
    if(source==="commute_distance")return routeDraft.distance??undefined;
    return undefined;
  };

  if(loadBlocked&&!isLoading)return <section className="mx-auto max-w-xl space-y-3 rounded-xl border border-border bg-card p-4">
    <h1 className="font-black">No se pudieron cargar tus ofertas</h1>
    <p className="text-sm text-muted-foreground">No se han modificado tus datos. Comprueba la conexión e inténtalo otra vez.</p>
    <button type="button" className={primaryButton} onClick={()=>{setStatusMessage("");setIsLoading(true);reloadWorkspace(n=>n+1);}}>Reintentar carga</button>
  </section>;
  if (isLoading) {
    return (
      <LoadingScreen
        title="Cargando evaluador de empleo"
        description="Recuperando ofertas, criterios y comparativas..."
        compact
      />
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-2.5 pb-5 [color-scheme:light_dark] [overflow-wrap:anywhere]">
      {statusMessage&&<div className={statusMessage==="Guardado"?"sr-only":"rounded-xl border border-border bg-card px-3 py-2"}>
        <p role="status" className="text-xs font-semibold text-muted-foreground">{statusMessage}</p>
        {(canRetry||conflict)&&<div className="mt-1 flex flex-wrap gap-2">
          {canRetry&&<button type="button" className={compactButton} disabled={isSaving} onClick={()=>saveData(offers,concepts,groups)}>Reintentar guardado</button>}
          <button type="button" className={compactButton} onClick={downloadDraft}>Descargar borrador</button>
          {conflict&&<button type="button" className={compactButton} onClick={()=>{
            if(confirm("¿Abrir la versión de la nube y quitar el borrador local?")){
              try{if(!unsynced.current||localStorage.getItem(localKey)===unsynced.current)localStorage.removeItem(localKey);}catch{}
              unsynced.current=null;window.location.reload();
            }
          }}>Recargar desde la nube</button>}
        </div>}
      </div>}

      <nav aria-label="Comparador" className={`z-30 grid grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs ${activeTab==="comparison"?"relative sm:sticky sm:top-[calc(2.25rem+env(safe-area-inset-top))]":"sticky top-[calc(2.25rem+env(safe-area-inset-top))]"}`}>
        {([{id:"offers_crud",label:"Mis ofertas",Icon:BriefcaseBusiness},{id:"comparison",label:"Comparar",Icon:ArrowLeftRight},{id:"settings",label:"Configuración",Icon:SlidersHorizontal}] as const).map(({id,label,Icon})=>(
          <button type="button" key={id} onClick={()=>go(id)} aria-current={activeTab===id?"page":undefined} className={`min-h-11 rounded-lg px-1 py-1 text-[11px] sm:text-sm font-bold flex flex-col sm:flex-row gap-0.5 sm:gap-2 items-center justify-center ${activeTab===id?"bg-primary/10 text-primary":"text-muted-foreground hover:bg-muted"}`}>
            <Icon size={15} aria-hidden="true"/>{label}
          </button>
        ))}
      </nav>

      {activeTab==="comparison"&&<OfferComparison offers={offers} results={evaluationResults}
        groups={groups} concepts={concepts} fuel={fuel} formatValue={formatValue}
        aId={offerIdA} bId={offerIdB} onA={setOfferIdA} onB={setOfferIdB}
        onSwap={()=>{setOfferIdA(offerIdB);setOfferIdB(offerIdA);}}
        onAdd={mutationsBlocked?undefined:()=>handleOpenOfferModal()}/>}

      {/* OFFERS: compact cards with the score and details on demand */}
      {activeTab==="offers_crud"&&<section aria-label="Mis ofertas" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-black text-foreground">Mis ofertas</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{offers.length} {offers.length===1?"puesto":"puestos"}</span>
            <button type="button" onClick={()=>handleOpenOfferModal()} disabled={mutationsBlocked} className={primaryButton}><Plus size={14} className="mr-1" aria-hidden="true"/> Oferta</button>
          </div>
        </div>
        {!offers.length&&<p className="rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">Todavía no hay ofertas. Pulsa + Oferta para empezar.</p>}
        <div className="grid items-start grid-cols-1 gap-2 md:grid-cols-2">
          {evaluationResults.map(result=>{
            const offer=offers.find(o=>o.id===result.offerId);
            if(!offer)return null;
            return <article key={offer.id} className="min-w-0 rounded-xl border border-border bg-card">
              <div className="flex gap-2 px-3 pt-3 pb-2 items-start">
                <div className="min-w-0 flex-1">
                  <h3 className="font-black leading-tight break-words">{offer.title}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground break-words">{[offer.company,formatModalityText(offer)].filter(Boolean).join(" · ")}</p>
                  {offer.isCurrent&&<span className="inline-block mt-1 rounded bg-emerald-500/10 px-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Puesto actual</span>}
                </div>
                <div className="shrink-0 text-right">
                  <ScoreLabel result={result}/>
                  {!!result.missingRequired&&<p className="text-[11px] text-muted-foreground">Provisional</p>}
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 pb-2">
                <button type="button" disabled={mutationsBlocked} onClick={()=>handleOpenOfferModal(offer)} className={compactButton}>Editar</button>
                <button type="button" onClick={()=>{if(offer.id===offerIdA)setOfferIdA(offers.find(o=>o.id===offerIdB&&o.id!==offer.id)?.id??offers.find(o=>o.id!==offer.id)?.id??offer.id);setOfferIdB(offer.id);go("comparison");}} className={compactButton}>Comparar</button>
              </div>
              <Fold name="offer-cards" label="Desglose de la nota" inset>
                <div className="space-y-1.5 pb-3 text-xs">
                  <p>Valor estimado: <strong>{formatCurrency(result.totalMonetaryValue)}/año</strong></p>
                  {result.missingRequired>0&&<p>Pendientes: {result.missingRequired}</p>}
                  {result.missingOptional>0&&<p>Extras sin dato: {result.missingOptional}</p>}
                  <PointsBreakdown result={result} offer={offer} concepts={concepts} fuel={fuel} formatValue={formatValue} formatCurrency={formatCurrency}/>
                  {offer.notes&&<p className="break-words text-muted-foreground">{offer.notes}</p>}
                  {!offer.isCurrent&&<button type="button" className="min-h-10 text-rose-600 dark:text-rose-400 font-bold" disabled={mutationsBlocked} onClick={()=>handleDeleteOffer(offer.id)}>Eliminar oferta</button>}
                </div>
              </Fold>
            </article>;
          })}
        </div>
      </section>}

      {/* Settings */}
      {activeTab==="settings"&&<section aria-label="Configuración de la plantilla" className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div><h2 className="text-sm font-black">Tu plantilla</h2><p className="text-xs text-muted-foreground">Abre un grupo para añadir o editar conceptos.</p></div>
          <button type="button" disabled={mutationsBlocked} onClick={()=>handleOpenGroupModal()} className={primaryButton+" shrink-0"}>+ Grupo</button>
        </div>
        <button type="button" className={compactButton+" w-full justify-between! gap-2"} disabled={mutationsBlocked} onClick={()=>setShowGroupWeights(true)}>
          <span className="flex items-center gap-2"><SlidersHorizontal aria-hidden="true" size={16}/> Pesos de grupos</span><span className="text-muted-foreground">Abrir mezclador ›</span>
        </button>
        <button type="button" className={compactButton+" w-full justify-start! gap-2 py-2 text-left"} disabled={mutationsBlocked} onClick={()=>setShowFuelSettings(true)}>
          <Fuel aria-hidden="true" size={16} className="shrink-0"/>
          <span className="min-w-0 flex-1">Combustible del coche<span className="block font-normal text-muted-foreground">{fuelSummary(fuel)} · común a todas las ofertas</span></span>
          <span className="shrink-0 text-muted-foreground">Editar ›</span>
        </button>
        {groups.map(group=>{
          const open=collapsedSettingsGroups[group.id]===false;
          const list=concepts.filter(c=>c.groupId===group.id);
          const limit=weights.find(w=>w.group.id===group.id);
          return <Fold key={group.id} label={group.name} meta={`${pointsText(limit?.baseMax??0)} %`}
            expanded={open} onToggle={()=>toggleSettingsGroupCollapse(group.id)}>
              <div className="space-y-2">
                <div>
                  <h3 className="text-xs font-bold text-muted-foreground">Conceptos del grupo <span className="tabular-nums">· {list.length}</span></h3>
                  {group.description&&<p className="mt-1 text-xs text-muted-foreground">{group.description}</p>}
                  {!!limit?.innerTotal&&<p className="mt-1 text-xs text-muted-foreground">Peso interno {pointsText(limit.innerTotal)} · {pointsText(limit.baseMax)} puntos a repartir</p>}
                </div>
                {list.length>0?<ul className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border/70 bg-background/65">
                  {list.map(c=><li key={c.id} className="px-2 pt-2 pb-1.5">
                    <div className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 break-words text-sm font-bold">{c.name}</span>
                      <span className="shrink-0 text-xs font-bold text-primary">{c.optional?"+":""}{pointsText(limit?.criteria.find(x=>x.concept.id===c.id)?.maxPoints??0)} pt máx.</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{scoreModeNames[c.scoreMode??"objective"]} · {c.optional?"Extra":`Peso ${c.weight}/${pointsText(limit?.innerTotal??0)}`}</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1">
                      <button type="button" aria-label={`Editar datos de ${c.name}`} disabled={mutationsBlocked} onClick={()=>handleOpenConceptModal(c)} className={compactButton+" gap-1 px-1"}>
                        <Pencil size={13} aria-hidden="true"/> Concepto
                      </button>
                      <button type="button" aria-label={`Editar puntuación de ${c.name}`} disabled={mutationsBlocked} onClick={()=>handleOpenConceptModal(c,undefined,"points")} className={compactButton+" gap-1 px-1"}>
                        <Gauge size={14} aria-hidden="true"/> Puntuación
                      </button>
                    </div>
                  </li>)}
                </ul>:<p className="text-xs text-muted-foreground">Este grupo aún no tiene conceptos.</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={compactButton+" text-primary"} disabled={mutationsBlocked} onClick={()=>handleOpenConceptModal(undefined,group.id)}>+ Concepto</button>
                  <button type="button" className={compactButton} disabled={mutationsBlocked} onClick={()=>handleOpenGroupModal(group)}>Editar grupo</button>
                </div>
              </div>
          </Fold>;
        })}
      </section>}

      {/* MODAL: EDIT / ADD OFFER WITH CAR COMMUTE CALCULATOR                       */}
      {showOfferModal&&<Editor title={editingOffer?"Editar oferta":"Nueva oferta"} onClose={()=>setShowOfferModal(false)} footer={<><button type="button" onClick={()=>setShowOfferModal(false)} className={compactButton+" flex-1 sm:flex-none"}>Cancelar</button>
          <button type="button" onClick={handleSaveOffer} className={primaryButton+" flex-1 sm:flex-none"}>Guardar oferta</button></>}>
            {offerError&&<p role="alert" className={errorNotice}>{offerError}</p>}
            <Fold label="Datos básicos" name="offer-editor" defaultOpen meta={offerTitle.trim()&&offerCompany.trim()?"Completo":"2 obligatorios"}>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block min-w-0 space-y-1 text-xs font-bold">Título del puesto *
                  <input aria-label="Título del puesto" className={inputStyle} placeholder="Ej. Product Owner" value={offerTitle} onChange={e=>{setOfferTitle(e.target.value);setOfferError("");}}/>
                </label>
                <label className="block min-w-0 space-y-1 text-xs font-bold">Empresa *
                  <input aria-label="Empresa" className={inputStyle} placeholder="Ej. Empresa" value={offerCompany} onChange={e=>{setOfferCompany(e.target.value);setOfferError("");}}/>
                </label>
                <label className="block min-w-0 space-y-1 text-xs font-bold">Ciudad o sede
                  <input className={inputStyle} placeholder="Opcional" value={offerLocation} onChange={e=>setOfferLocation(e.target.value)}/>
                </label>
                <label className="flex min-h-11 items-center gap-2 self-end rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs font-bold">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={offerIsCurrent} onChange={e=>setOfferIsCurrent(e.target.checked)}/> Es mi puesto actual
                </label>
              </div>
              <div className="mt-2">
                <Fold label="Calendario laboral" nested meta="Opcional">
                  <WorkCalendarFields hours={offerAnnualHours} days={offerAnnualDays}
                    onHours={v=>{setOfferAnnualHours(v);setOfferError("");}} onDays={v=>{setOfferAnnualDays(v);setOfferError("");}}/>
                </Fold>
              </div>
            </Fold>
            <p className="text-xs font-black text-muted-foreground uppercase tracking-wide pt-1">Evaluación por grupos</p>
              {groups.map((group) => {
                const criteria=concepts.filter(c=>c.groupId===group.id);
                if(!criteria.length)return null;
                const pointLimits=weights.find(w=>w.group.id===group.id)?.criteria;
                const pending=criteria.filter(c=>{
                  if(!pointLimits?.some(entry=>entry.concept.id===c.id&&entry.maxPoints>0))return false;
                  const mode=c.scoreMode??"objective";
                  const needsDatum=mode==="objective"||(mode==="both"&&(c.personalWeight??50)<100);
                  const needsOpinion=mode==="personal"||(mode==="both"&&(c.personalWeight??50)>0);
                  const missingDatum=conceptSource(c)!=="value"?routeValue(c)===undefined:c.id!=="c_telework"&&offerValues[c.id]===undefined;
                  return !c.optional&&((needsDatum&&missingDatum)||(needsOpinion&&offerPersonalScores[c.id]===undefined));
                }).length;
                return <Fold key={group.id} label={group.name} name="offer-editor" meta={pending?`${pending} sin dato`:undefined}>

                  <div className="space-y-2">{criteria.map(c=>{
                    const drivesWork=c.id===intakeOwners.work,drivesCar=c.id===intakeOwners.car;
                    const measured=offerValues[c.id],source=conceptSource(c);
                    const routeTitle=drivesCar&&source==="commute_time"&&(c.id==="c_commute"||c.name==="Tiempo de trayecto");
                    const title=routeTitle?"Ruta al trabajo":c.name;
                    const unit=conceptUnitText(c);
                    return <section aria-label={title} key={c.id} className="space-y-2 rounded-xl border border-border bg-card p-2 sm:p-3">
                    <div className="flex flex-wrap items-baseline gap-1.5"><h3 className="min-w-0 break-words font-bold">{title}</h3>{c.optional&&<span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">Extra</span>}</div>
                    {c.description&&<p className="break-words text-xs leading-relaxed text-muted-foreground">{c.description}</p>}
                    {drivesWork&&workPatternFields}
                    {c.scoreMode!=="personal"&&(source!=="value"?
                      (!drivesCar&&<p className="rounded-lg bg-muted p-2 text-xs">Dato de la ruta: <strong>{formatValue(c,routeValue(c))}</strong></p>):
                      c.id==="c_telework"?null:
                      c.unit==="SCORE_10"?<RatingScale label="Dato · escala de 0 a 10" accessibleLabel={`Dato de ${c.name}`}
                        value={typeof measured==="number"?measured:undefined}
                        onChange={value=>setOfferValues(previous=>{const next={...previous};if(value===undefined)delete next[c.id];else next[c.id]=value;return next;})}/>:
                      <label className="block min-w-0 space-y-1 text-xs font-bold">
                        <span>{c.unit==="BOOLEAN"?"Selecciona una respuesta":unit?`Dato (${unit})`:"Dato"}</span>
                        {c.unit==="BOOLEAN"?<select aria-label={c.name} className={inputStyle} value={measured===undefined?"":String(!!measured)} onChange={e=>{
                          const v=e.target.value;setOfferValues(previous=>{const next={...previous};if(v==="")delete next[c.id];else next[c.id]=v==="true";return next});
                        }}><option value="">Sin dato</option><option value="true">Sí</option><option value="false">No</option></select>:
                        <input aria-label={c.name} className={inputStyle} type="number" step="any" value={typeof measured==="number"?measured:""} onChange={e=>{
                          const v=e.target.value;setOfferValues(previous=>{const next={...previous};if(v==="")delete next[c.id];else next[c.id]=Number(v);return next});
                        }}/>}
                      </label>)}
                    {drivesCar&&renderRouteFields(!routeTitle)}
                    {c.scoreMode&&c.scoreMode!=="objective"&&<RatingScale label="Mi valoración" accessibleLabel={`Mi valoración de ${c.name}`}
                      value={offerPersonalScores[c.id]} onChange={value=>setOfferPersonalScores(previous=>{const next={...previous};if(value===undefined)delete next[c.id];else next[c.id]=value;return next;})}/>}
                    <Fold label="Comentario" meta={offerConceptNotes[c.id]?"Añadido":undefined} quiet>
                      <label className="block space-y-1"><span className="sr-only">Comentario</span>
                      <input className={inputStyle} value={offerConceptNotes[c.id]??""} onChange={e=>setOfferConceptNotes(old=>({...old,[c.id]:e.target.value}))}/>
                      </label>
                    </Fold>
                  </section>;})}</div>
                </Fold>;
              })}
            {(!intakeOwners.work||!intakeOwners.car)&&<Fold label={!intakeOwners.work?"Modalidad y trayecto":"Ruta al trabajo"} name="offer-editor" meta="Datos de la oferta">
              <div className="space-y-2">{!intakeOwners.work&&workPatternFields}{!intakeOwners.car&&renderRouteFields(!intakeOwners.work)}</div>
            </Fold>}
            <Fold label="Notas de la oferta" name="offer-editor">
                <textarea aria-label="Notas de la oferta" className={inputStyle} rows={3} value={offerNotes} onChange={e=>setOfferNotes(e.target.value)} />
              </Fold>
      </Editor>}

      {/* MODAL: ADD / EDIT GROUP                                                  */}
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
      {showConceptModal&&<Editor key={conceptSection} aligned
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
        {!editingConcept&&<p className="text-xs font-bold text-primary">Paso {conceptSection==="data"?"1 de 2 · Concepto":"2 de 2 · Puntuación"}</p>}
        {conceptSection==="data"?<>
          <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2">
            <p className="font-bold">Qué quieres comparar</p>
            <p className="text-xs text-muted-foreground">Aquí eliges lo que vas a rellenar en cada oferta.</p>
          </div>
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
