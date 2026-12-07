"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { DecisionSummary } from "./DecisionSummary";
import { ScoringFields, inputStyle, scoreModeNames, unitNames } from "./ScoringFields";
import { readAmount } from "./decisionMetrics";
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
  DEFAULT_OFFERS,
  evaluateJobOffers,
  calculateConceptMonetaryValue,
  calculateCommuteAnnualExpense,
  objectiveValue,
  conceptScore,
  scoreScale,
} from "./initialData";

type ActiveTab = "comparison" | "all_offers" | "offers_crud" | "settings";
type FilterScope = "all" | "group" | "concept";

export function JobOfferEvaluatorModule() {
  const [groups, setGroups] = useState<ConceptGroup[]>(DEFAULT_GROUPS);
  const [concepts, setConcepts] = useState<Concept[]>(DEFAULT_CONCEPTS);
  const [offers, setOffers] = useState<JobOffer[]>(DEFAULT_OFFERS);

  const [activeTab, setActiveTab] = useState<ActiveTab>("offers_crud");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string>("");

  // 2-Column Side-by-Side Selection State
  const [offerIdA, setOfferIdA] = useState<string>("");
  const [offerIdB, setOfferIdB] = useState<string>("");
  const [showPickerA, setShowPickerA] = useState<boolean>(false);
  const [showPickerB, setShowPickerB] = useState<boolean>(false);

  // Granular Filter State
  const [filterScope, setFilterScope] = useState<FilterScope>("all");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("all");
  const [selectedConceptId, setSelectedConceptId] = useState<string>("all");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [collapsedSettingsGroups, setCollapsedSettingsGroups] = useState<Record<string, boolean>>({});

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const isCurrentlyCollapsed = prev[groupId] !== false;
      return {
        ...prev,
        [groupId]: !isCurrentlyCollapsed,
      };
    });
  };

  const toggleSettingsGroupCollapse = (groupId: string) => {
    setCollapsedSettingsGroups((prev) => {
      const isCurrentlyCollapsed = prev[groupId] !== false;
      return {
        ...prev,
        [groupId]: !isCurrentlyCollapsed,
      };
    });
  };

  // Offer Modal State
  const [showOfferModal, setShowOfferModal] = useState<boolean>(false);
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
  const [offerCommuteFuelL100, setOfferCommuteFuelL100] = useState<number>(6.5);
  const [offerFuelPriceEurL, setOfferFuelPriceEurL] = useState<number>(1.55);

  // Concept Modal State
  const [showConceptModal, setShowConceptModal] = useState<boolean>(false);
  const [editingConcept, setEditingConcept] = useState<Concept | null>(null);
  const [conceptName, setConceptName] = useState<string>("");
  const [conceptGroupId, setConceptGroupId] = useState<string>("g_direct");
  const [conceptDescription, setConceptDescription] = useState<string>("");
  const [scoring, setScoring] = useState<Partial<Concept>>({});
  const [offerPersonalScores, setOfferPersonalScores] = useState<Record<string, number>>({});
  const [offerNotes, setOfferNotes] = useState("");
  const [groupWeight, setGroupWeight] = useState(1);

  // Group Modal State
  const [showGroupModal, setShowGroupModal] = useState<boolean>(false);
  const [editingGroup, setEditingGroup] = useState<ConceptGroup | null>(null);
  const [groupName, setGroupName] = useState<string>("");
  const [groupDescription, setGroupDescription] = useState<string>("");
  const [groupColor, setGroupColor] = useState<string>("emerald");

  const revision = useRef<string|null>(null);
  const pendingWrite = useRef(Promise.resolve());
  const localKey = "toolhub_job_offer_draft";
  const [canRetry, setCanRetry] = useState(false);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    let disposed = false;
    async function loadData() {
      let draft: {offers:JobOffer[];concepts:Concept[];groups:ConceptGroup[];revision:string|null} | null = null;
      try {draft=JSON.parse(localStorage.getItem(localKey)??"null");} catch {}
      try {
        const res=await fetch("/api/job-offer-evaluator",{cache:"no-store"});
        if(!res.ok) throw Error("Workspace unavailable");
        const data=await res.json();
        if(disposed)return;
        if(!data.isFallback)revision.current=data.revision;
        if(draft && (data.isFallback||draft.revision===data.revision)){
          setOffers(draft.offers);setConcepts(draft.concepts);setGroups(draft.groups);revision.current=draft.revision;setCanRetry(true);setStatusMessage("Cambios pendientes de sincronizar");
        }else{
          setOffers(data.offers);setConcepts(data.concepts);setGroups(data.groups);
          if(draft){setConflict(true);setStatusMessage("Hay un borrador local y una versión más reciente en la nube");}
          else if(data.isFallback)setStatusMessage("Nube no disponible");
        }
      } catch {
        if(disposed)return;
        if(draft){setOffers(draft.offers);setConcepts(draft.concepts);setGroups(draft.groups);revision.current=draft.revision;setCanRetry(true);}
        setStatusMessage("Nube no disponible");
      } finally {if(!disposed)setIsLoading(false);}
    }
    void loadData();
    return ()=>{disposed=true;};
  }, []);

  useEffect(() => {
    if (!offers.length) return;
    const current=offers.find(o=>o.isCurrent)??offers[0];
    const other=offers.find(o=>o.id!==current.id)??current;
    if(!offers.some(o=>o.id===offerIdA))setOfferIdA(current.id);
    if(!offers.some(o=>o.id===offerIdB))setOfferIdB(other.id);
  },[offers,offerIdA,offerIdB]);

  function saveData(nextOffers:JobOffer[],nextConcepts:Concept[],nextGroups:ConceptGroup[]) {
    if(conflict){alert("Descarga el borrador y vuelve a cargar la versión de la nube antes de editar.");return;}
    setOffers(nextOffers);setConcepts(nextConcepts);setGroups(nextGroups);
    setStatusMessage("Guardando...");
    const snapshot={offers:nextOffers,concepts:nextConcepts,groups:nextGroups};
    const saveDraft=()=>{try{localStorage.setItem(localKey,JSON.stringify({...snapshot,revision:revision.current}));return true;}catch{return false;}};
    saveDraft();
    pendingWrite.current=pendingWrite.current.then(async ()=>{
      saveDraft();
      try{
        const res=await fetch("/api/job-offer-evaluator",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"full_sync",...snapshot,revision:revision.current})});
        if(res.status===409){setConflict(true);setCanRetry(false);setStatusMessage("Conflicto de versiones · borrador guardado en este navegador");return;}
        if(!res.ok)throw Error("Cloud save failed");
        const data=await res.json();revision.current=data.revision;
        setCanRetry(false);setConflict(false);setStatusMessage("Guardado");
        try {localStorage.removeItem(localKey);} catch {}
      }catch{setCanRetry(true);setStatusMessage(saveDraft()?"Guardado local · pendiente de sincronizar":"No se pudo guardar");}
    });
  }

  function downloadDraft(){
    const raw=localStorage.getItem(localKey);
    if(!raw)return;
    const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="borrador-ofertas.json";a.click();URL.revokeObjectURL(url);
  }

  const evaluationResults = useMemo(() => {
    return evaluateJobOffers(offers, concepts, groups);
  }, [offers, concepts, groups]);

  const selectedOfferA = useMemo(() => {
    return offers.find((o) => o.id === offerIdA) || offers[0];
  }, [offers, offerIdA]);

  const selectedOfferB = useMemo(() => {
    return offers.find((o) => o.id === offerIdB) || offers[1] || offers[0];
  }, [offers, offerIdB]);

  const evalResultA = useMemo(() => {
    return evaluationResults.find((r) => r.offerId === offerIdA);
  }, [evaluationResults, offerIdA]);

  const evalResultB = useMemo(() => {
    return evaluationResults.find((r) => r.offerId === offerIdB);
  }, [evaluationResults, offerIdB]);

  // Commute cost computations
  const commuteCostA = useMemo(() => {
    return selectedOfferA ? calculateCommuteAnnualExpense(selectedOfferA) : 0;
  }, [selectedOfferA]);

  const commuteCostB = useMemo(() => {
    return selectedOfferB ? calculateCommuteAnnualExpense(selectedOfferB) : 0;
  }, [selectedOfferB]);

  // Filter concepts based on selection scope
  const filteredConcepts = useMemo(() => {
    if (filterScope === "group" && selectedGroupId !== "all") {
      return concepts.filter((c) => c.groupId === selectedGroupId);
    }
    if (filterScope === "concept" && selectedConceptId !== "all") {
      return concepts.filter((c) => c.id === selectedConceptId);
    }
    return concepts;
  }, [concepts, filterScope, selectedGroupId, selectedConceptId]);

  // Group concepts by ConceptGroup
  const groupedConcepts = useMemo(() => {
    const map = new Map<string, Concept[]>();
    groups.forEach((g) => map.set(g.id, []));
    filteredConcepts.forEach((c) => {
      const list = map.get(c.groupId) || [];
      list.push(c);
      map.set(c.groupId, list);
    });
    return Array.from(map.entries())
      .filter(([_, list]) => list.length > 0)
      .map(([groupId, list]) => ({
        group: groups.find((g) => g.id === groupId) || {
          id: groupId,
          name: "Otros",
          description: "",
          color: "gray",
        },
        concepts: list,
      }));
  }, [groups, filteredConcepts]);

  // Modality helper formatter
  const formatModalityText = (offer?: JobOffer) => {
    if (!offer) return "";
    const city = offer.location ? `${offer.location} • ` : "";
    if (offer.workModality === "remoto") return `${city}100% Remoto`;
    if (offer.workModality === "presencial") return `${city}100% Presencial (5d oficina)`;
    if (offer.workModality === "hibrido") {
      const office = offer.officeDaysPerWeek !== undefined ? offer.officeDaysPerWeek : 3;
      const remote = Math.max(0, 5 - office);
      return `${city}Híbrido (${office}d oficina / ${remote}d teletrabajo)`;
    }
    return offer.location || "";
  };

  // Handle Offer Modal
  const handleOpenOfferModal = (offerToEdit?: JobOffer) => {
    if (offerToEdit) {
      setEditingOffer(offerToEdit);
      setOfferTitle(offerToEdit.title);
      setOfferCompany(offerToEdit.company);
      setOfferLocation(offerToEdit.location || "");
      setOfferWorkModality(offerToEdit.workModality || "hibrido");
      setOfferOfficeDays(
        offerToEdit.officeDaysPerWeek !== undefined ? offerToEdit.officeDaysPerWeek : 3
      );
      setOfferAnnualHours(offerToEdit.annualWorkHours?.toString() ?? "");
      setOfferAnnualDays(offerToEdit.annualWorkDays?.toString() ?? "");
      setOfferIsCurrent(offerToEdit.isCurrent);
      setOfferStatus(offerToEdit.status);
      setOfferValues(offerToEdit.values || {});
      setOfferConceptNotes(offerToEdit.conceptNotes || {});
      setOfferCommuteKm(offerToEdit.commuteKmOneWay?.toString() ?? "");
      setOfferPersonalScores(offerToEdit.personalScores ?? {});
      setOfferNotes(offerToEdit.notes ?? "");
      setOfferCommuteFuelL100(offerToEdit.commuteFuelL100 || 6.5);
      setOfferFuelPriceEurL(offerToEdit.fuelPriceEurL || 1.55);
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
      setOfferValues({c_telework:2});
      setOfferPersonalScores({});
      setOfferNotes("");
      setOfferConceptNotes({});
      setOfferCommuteKm("");
      setOfferCommuteFuelL100(6.5);
      setOfferFuelPriceEurL(1.55);
    }
    setShowOfferModal(true);
  };

  const handleModalityChange = (modality: WorkModality) => {
    setOfferWorkModality(modality);
    let officeDays = 0;
    if (modality === "presencial") officeDays = 5;
    else if (modality === "hibrido") officeDays = offerOfficeDays || 3;
    else if (modality === "remoto") officeDays = 0;

    setOfferOfficeDays(officeDays);

    // Auto update c_telework value
    const teleworkDays = Math.max(0, 5 - officeDays);
    setOfferValues((prev) => ({
      ...prev,
      c_telework: teleworkDays,
    }));
  };

  const handleOfficeDaysChange = (days: number) => {
    setOfferOfficeDays(days);
    const teleworkDays = Math.max(0, 5 - days);
    setOfferValues((prev) => ({
      ...prev,
      c_telework: teleworkDays,
    }));
  };

  const handleSaveOffer = () => {
    if (!offerTitle.trim() || !offerCompany.trim()) {
      alert("Introduce el título del puesto y el nombre de la empresa.");
      return;
    }

    const annualWorkHours = offerAnnualHours === "" ? undefined : readAmount(Number(offerAnnualHours), 8760);
    const annualWorkDays = offerAnnualDays === "" ? undefined : readAmount(Number(offerAnnualDays), 366);
    if ((offerAnnualHours !== "" && !annualWorkHours) || (offerAnnualDays !== "" && (!annualWorkDays || !Number.isInteger(annualWorkDays)))) {
      alert("Introduce unas horas anuales válidas y entre 1 y 366 días laborables, o déjalos en blanco.");
      return;
    }
    if (offerCommuteKm !== "" && (!Number.isFinite(Number(offerCommuteKm)) || Number(offerCommuteKm)<0)) {
      alert("Introduce una distancia válida o deja el campo en blanco."); return;
    }
    let updatedOffers = [...offers];

    if (offerIsCurrent) {
      updatedOffers = updatedOffers.map((o) => ({
        ...o,
        isCurrent: false,
        status: o.status === "current" ? ("received" as OfferStatus) : o.status,
      }));
    }

    const calculatedTelework =
      offerWorkModality === "remoto"
        ? 5
        : offerWorkModality === "presencial"
        ? 0
        : Math.max(0, 5 - offerOfficeDays);

    const finalValues = {
      ...offerValues,
      c_telework: calculatedTelework,
    };

    const offerId = editingOffer ? editingOffer.id : `offer_${Date.now()}`;
    const newOffer: JobOffer = {
      id: offerId,
      title: offerTitle,
      company: offerCompany,
      location: offerLocation,
      workModality: offerWorkModality,
      officeDaysPerWeek:
        offerWorkModality === "remoto"
          ? 0
          : offerWorkModality === "presencial"
          ? 5
          : offerOfficeDays,
      isCurrent: offerIsCurrent,
      status: offerIsCurrent ? "current" : offerStatus,
      values: finalValues,
      conceptNotes: offerConceptNotes,
      personalScores: offerPersonalScores,
      notes: offerNotes,
      createdAt: editingOffer?.createdAt ?? new Date().toISOString(),
      annualWorkHours: annualWorkHours ?? undefined,
      annualWorkDays: annualWorkDays ?? undefined,
      commuteKmOneWay: offerCommuteKm === "" ? undefined : Number(offerCommuteKm),
      commuteFuelL100: Number(offerCommuteFuelL100),
      fuelPriceEurL: Number(offerFuelPriceEurL),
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
  const liveCommuteCost = useMemo(() => {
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
      values: offerValues,
      annualWorkDays: readAmount(Number(offerAnnualDays), 366) ?? undefined,
      commuteKmOneWay: offerCommuteKm === "" ? undefined : Number(offerCommuteKm),
      commuteFuelL100: Number(offerCommuteFuelL100),
      fuelPriceEurL: Number(offerFuelPriceEurL),
    };
    return calculateCommuteAnnualExpense(tempOffer);
  }, [
    offerLocation,
    offerWorkModality,
    offerOfficeDays,
    offerValues,
    offerAnnualDays,
    offerCommuteKm,
    offerCommuteFuelL100,
    offerFuelPriceEurL,
  ]);

  // Concept Modal Handlers
  const handleOpenConceptModal = (c?: Concept, groupId?: string) => {
    setEditingConcept(c ?? null);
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
      : scoring.scoreMode === "personal" || scoring.objectiveSource === "fuel" ? "weighted_score"
      : scoring.unit === "EUR_YEAR" || scoring.unit === "EUR_MONTH" ? "monetary_direct"
      : scoring.monetaryEquivalencePerUnit ? "monetary_calculated" : "weighted_score",
  });

  const handleSaveConcept = () => {
    const next = makeConcept();
    if (!next.name || !groups.some(g=>g.id===next.groupId)) return alert("Introduce un nombre y elige un grupo.");
    const [zero,ten] = scoreScale(next);
    if (next.scoreMode !== "personal" && (!Number.isFinite(zero)||!Number.isFinite(ten)||zero===ten)) return alert("La escala debe tener dos valores distintos.");
    if (!Number.isFinite(next.weight)||next.weight<0||next.weight>10||(next.personalWeight!==undefined&&(next.personalWeight<0||next.personalWeight>100))) return alert("Revisa los pesos.");
    if (next.scoreMode!=="personal" && next.objectiveSource!=="fuel" && next.unit==="CUSTOM" && !next.customUnit?.trim()) return alert("Indica el nombre de la unidad.");
    next.id = editingConcept?.id ?? `c_${crypto.randomUUID()}`;
    saveData(offers, editingConcept ? concepts.map(c=>c.id===next.id?next:c) : [...concepts,next], groups);
    setCollapsedSettingsGroups(old=>({...old,[next.groupId]:false}));
    setShowConceptModal(false);
  };

  const handleDeleteConcept = (id: string) => {
    if (confirm("¿Eliminar este concepto de la lista de evaluación?")) {
      const updatedConcepts = concepts.filter((c) => c.id !== id);
      saveData(offers, updatedConcepts, groups);
    }
  };

  // Group Management Handlers
  const handleOpenGroupModal = (groupToEdit?: ConceptGroup) => {
    setGroupWeight(groupToEdit?.weight ?? 1);
    if (groupToEdit) {
      setEditingGroup(groupToEdit);
      setGroupName(groupToEdit.name);
      setGroupDescription(groupToEdit.description || "");
      setGroupColor(groupToEdit.color || "emerald");
    } else {
      setEditingGroup(null);
      setGroupName("");
      setGroupDescription("");
      setGroupColor("emerald");
    }
    setShowGroupModal(true);
  };

  const handleSaveGroup = () => {
    if (!groupName.trim()) {
      alert("Introduce un nombre para el grupo.");
      return;
    }

    const groupId = editingGroup ? editingGroup.id : `g_${Date.now()}`;
    const newGroup: ConceptGroup = {
      id: groupId,
      name: groupName,
      description: groupDescription,
      color: groupColor,
      weight: Math.max(0, Math.min(10, groupWeight)),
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
      alert("Debe existir al menos un grupo de conceptos.");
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
        return `${formatCurrency(num)}/año`;
      case "EUR_MONTH":
        return `${formatCurrency(num)}/mes`;
      case "DAYS_YEAR":
        return `${num} días/año`;
      case "DAYS_WEEK":
        return `${num} días/sem`;
      case "MINUTES_DAY":
        return `${num} min/día`;
      case "SCORE_10":
        return `${num}/10`;
      case "CUSTOM":
        return `${num} ${concept.customUnit ?? ""}`;
      default:
        return `${num}`;
    }
  };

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
    <div className="max-w-6xl mx-auto space-y-4 pb-12">
      {/* -------------------- SIMPLE CLEAN HEADER -------------------- */}
      <div className="bg-card rounded-2xl border border-border p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-primary block">
            EVALUADOR DE PUESTOS Y OFERTAS DE EMPLEO
          </span>
          <h1 className="text-lg font-black text-foreground tracking-tight">
            Análisis y Comparativa de Empleo
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {canRetry&&<button type="button" className="text-xs text-primary font-bold" onClick={()=>saveData(offers,concepts,groups)}>Reintentar guardado</button>}
          {conflict&&<div className="flex flex-wrap gap-2">
            <button type="button" className="text-xs text-primary font-bold" onClick={downloadDraft}>Descargar borrador</button>
            <button type="button" className="text-xs text-primary font-bold" onClick={()=>{if(confirm("¿Abrir la versión de la nube y quitar el borrador local?")){localStorage.removeItem(localKey);window.location.reload();}}}>Recargar desde la nube</button>
          </div>}
          {statusMessage && (
            <span className={`text-[10px] font-bold px-2 py-1 rounded-md border ${statusMessage === "Guardando..." ? "text-primary bg-primary/10 border-primary/20" : statusMessage === "Guardado" ? "text-emerald-500 bg-emerald-500/10 border-emerald-500/20" : "text-amber-600 bg-amber-500/10 border-amber-500/20"}`}>
              {statusMessage}
            </span>
          )}
          <button
            onClick={() => handleOpenOfferModal()}
            className="px-3 py-1.5 bg-primary text-primary-foreground font-black text-xs rounded-xl hover:bg-primary-hover transition cursor-pointer uppercase tracking-wider"
          >
            + Nueva Oferta
          </button>
        </div>
      </div>

      {/* -------------------- MAIN NAVIGATION TABS -------------------- */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-muted/60 p-1 rounded-2xl border border-border">
        <button
          onClick={() => setActiveTab("all_offers")}
          className={`py-2 px-1.5 sm:px-3 rounded-xl font-black text-[10px] sm:text-xs uppercase tracking-wider transition cursor-pointer text-center ${
            activeTab === "all_offers"
              ? "bg-card text-foreground shadow-2xs border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="sm:hidden">1. General ({offers.length})</span>
          <span className="hidden sm:inline">1. Visión General ({offers.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("comparison")}
          className={`py-2 px-1.5 sm:px-3 rounded-xl font-black text-[10px] sm:text-xs uppercase tracking-wider transition cursor-pointer text-center ${
            activeTab === "comparison"
              ? "bg-card text-foreground shadow-2xs border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="sm:hidden">2. Comparativa</span>
          <span className="hidden sm:inline">2. Comparativa Frente a Frente</span>
        </button>

        <button
          onClick={() => setActiveTab("offers_crud")}
          className={`py-2 px-1.5 sm:px-3 rounded-xl font-black text-[10px] sm:text-xs uppercase tracking-wider transition cursor-pointer text-center ${
            activeTab === "offers_crud"
              ? "bg-card text-foreground shadow-2xs border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="sm:hidden">3. Ofertas</span>
          <span className="hidden sm:inline">3. Mis ofertas</span>
        </button>

        <button
          onClick={() => setActiveTab("settings")}
          className={`py-2 px-1.5 sm:px-3 rounded-xl font-black text-[10px] sm:text-xs uppercase tracking-wider transition cursor-pointer text-center ${
            activeTab === "settings"
              ? "bg-card text-foreground shadow-2xs border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="sm:hidden">4. Ajustes ({concepts.length})</span>
          <span className="hidden sm:inline">4. Configuración ({concepts.length})</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: PARALLEL 2-COLUMN SIDE-BY-SIDE COMPARISON VIEW                      */}
      {/* ========================================================================= */}
      {activeTab === "comparison" && (
        <div className="space-y-4">
          {/* VISUAL EXECUTIVE SELECTOR TOGGLE CARDS */}
          <div className="bg-card rounded-2xl border border-border p-4 space-y-4">
            <h2 className="text-xs font-black uppercase tracking-wider text-foreground">
              Selecciona los 2 Puestos a Comparar Frente a Frente:
            </h2>

            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {/* Position 1 (Base / Left) Compact Card */}
              <div className="bg-muted/40 p-2.5 sm:p-3 rounded-xl border border-border flex flex-col justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <span className="text-[8px] sm:text-[9px] font-black uppercase text-muted-foreground block break-words">
                    PUESTO #1 (BASE)
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-xs font-black text-foreground break-words">
                      {selectedOfferA?.title || "Seleccionar Puesto"}
                    </span>
                    {selectedOfferA?.isCurrent && (
                      <span className="text-[8px] sm:text-[9px] font-black uppercase px-1 py-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded shrink-0">
                        [ACTUAL]
                      </span>
                    )}
                  </div>
                  <p className="text-[9px] sm:text-[10px] font-semibold text-muted-foreground break-words">
                    {selectedOfferA?.company}
                  </p>
                </div>

                <button
                  onClick={() => setShowPickerA(true)}
                  className="w-full px-2 py-1 sm:px-2.5 sm:py-1.5 bg-card hover:bg-muted text-foreground font-black text-[9px] sm:text-[10px] uppercase border border-border rounded-lg cursor-pointer shrink-0 transition text-center"
                >
                  [CAMBIAR]
                </button>
              </div>

              {/* Position 2 (Comparison / Right) Compact Card */}
              <div className="bg-primary/5 p-2.5 sm:p-3 rounded-xl border border-primary/30 flex flex-col justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <span className="text-[8px] sm:text-[9px] font-black uppercase text-primary block break-words">
                    PUESTO #2 (COMPARAR)
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-xs font-black text-foreground break-words">
                      {selectedOfferB?.title || "Seleccionar Puesto"}
                    </span>
                    {selectedOfferB?.isCurrent && (
                      <span className="text-[8px] sm:text-[9px] font-black uppercase px-1 py-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded shrink-0">
                        [ACTUAL]
                      </span>
                    )}
                  </div>
                  <p className="text-[9px] sm:text-[10px] font-semibold text-muted-foreground break-words">
                    {selectedOfferB?.company}
                  </p>
                </div>

                <button
                  onClick={() => setShowPickerB(true)}
                  className="w-full px-2 py-1 sm:px-2.5 sm:py-1.5 bg-primary text-primary-foreground font-black text-[9px] sm:text-[10px] uppercase rounded-lg cursor-pointer shrink-0 transition hover:bg-primary-hover text-center"
                >
                  [CAMBIAR]
                </button>
              </div>
            </div>

            {/* Granular Filtering Control Row */}
            <div className="pt-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-muted-foreground uppercase text-[10px]">
                  Filtrar Conceptos:
                </span>
                <div className="flex bg-muted p-0.5 rounded-xl border border-border">
                  <button
                    onClick={() => {
                      setFilterScope("all");
                      setSelectedGroupId("all");
                      setSelectedConceptId("all");
                    }}
                    className={`px-2.5 py-1 rounded-lg font-black uppercase text-[10px] transition cursor-pointer ${
                      filterScope === "all"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    Todos
                  </button>

                  <button
                    onClick={() => {
                      setFilterScope("group");
                      if (selectedGroupId === "all") setSelectedGroupId(groups[0]?.id || "all");
                    }}
                    className={`px-2.5 py-1 rounded-lg font-black uppercase text-[10px] transition cursor-pointer ${
                      filterScope === "group"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    Por Grupo
                  </button>

                  <button
                    onClick={() => {
                      setFilterScope("concept");
                      if (selectedConceptId === "all") setSelectedConceptId(concepts[0]?.id || "all");
                    }}
                    className={`px-2.5 py-1 rounded-lg font-black uppercase text-[10px] transition cursor-pointer ${
                      filterScope === "concept"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    Por Concepto
                  </button>
                </div>
              </div>

              {/* Dynamic Filter Dropdown */}
              {filterScope === "group" && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-muted-foreground text-[10px] uppercase">Grupo:</span>
                  <select
                    value={selectedGroupId}
                    onChange={(e) => setSelectedGroupId(e.target.value)}
                    className="px-2.5 py-1 rounded-xl border border-border bg-background font-bold text-xs"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {filterScope === "concept" && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-muted-foreground text-[10px] uppercase">Concepto:</span>
                  <select
                    value={selectedConceptId}
                    onChange={(e) => setSelectedConceptId(e.target.value)}
                    className="px-2.5 py-1 rounded-xl border border-border bg-background font-bold text-xs"
                  >
                    {concepts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {selectedOfferA && selectedOfferB && (
            <>
              <DecisionSummary offers={[selectedOfferA, selectedOfferB]} />
            </>
          )}

          {/* TOP COMPARISON SUMMARY HEADER CARDS (2 COLUMNS) */}
          <div className="grid grid-cols-2 gap-2 sm:gap-4">
            {/* Position 1 Summary */}
            <div className="bg-card rounded-2xl border border-border p-2.5 sm:p-4 space-y-2 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1">
                  <span className="text-[8px] sm:text-[10px] font-black uppercase px-1.5 py-0.5 bg-muted text-muted-foreground rounded border border-border inline-block break-words">
                    {selectedOfferA?.isCurrent ? "[ACTUAL]" : "[PUESTO #1]"}
                  </span>
                  <span className="text-[10px] sm:text-xs font-black text-primary shrink-0">
                    {evalResultA?.compositeScore ?? "—"} / 100 {evalResultA?.missingRequired ? "(provisional)" : ""}
                  </span>
                  {!!evalResultA?.missingOptional && <span className="text-[10px] text-muted-foreground"> · {evalResultA.missingOptional} opcionales omitidos</span>}
                </div>
                <div>
                  <h2 className="text-xs sm:text-base font-black text-foreground break-words">{selectedOfferA?.title}</h2>
                  <p className="text-[10px] sm:text-xs font-bold text-muted-foreground break-words">
                    {selectedOfferA?.company} • {formatModalityText(selectedOfferA)}
                  </p>
                </div>
              </div>

              <div className="bg-muted/40 p-2 sm:p-2.5 rounded-xl border border-border text-center">
                <span className="text-[8px] sm:text-[9px] font-extrabold uppercase text-muted-foreground block break-words">
                  Valor personal estimado
                </span>
                <span className="text-sm sm:text-xl font-black text-foreground block break-words">
                  {formatCurrency(evalResultA?.totalMonetaryValue || 0)}/año
                </span>
              </div>
            </div>

            {/* Position 2 Summary */}
            <div className="bg-card rounded-2xl border border-primary/50 ring-1 ring-primary/20 p-2.5 sm:p-4 space-y-2 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1">
                  <span className="text-[8px] sm:text-[10px] font-black uppercase px-1.5 py-0.5 bg-primary text-primary-foreground rounded inline-block break-words">
                    {selectedOfferB?.isCurrent ? "[ACTUAL]" : "[PUESTO #2]"}
                  </span>
                  <span className="text-[10px] sm:text-xs font-black text-primary shrink-0">
                    {evalResultB?.compositeScore ?? "—"} / 100 {evalResultB?.missingRequired ? "(provisional)" : ""}
                  </span>
                  {!!evalResultB?.missingOptional && <span className="text-[10px] text-muted-foreground"> · {evalResultB.missingOptional} opcionales omitidos</span>}
                </div>
                <div>
                  <h2 className="text-xs sm:text-base font-black text-foreground break-words">{selectedOfferB?.title}</h2>
                  <p className="text-[10px] sm:text-xs font-bold text-muted-foreground break-words">
                    {selectedOfferB?.company} • {formatModalityText(selectedOfferB)}
                  </p>
                </div>
              </div>

              <div className="bg-muted/40 p-2 sm:p-2.5 rounded-xl border border-border text-center">
                <span className="text-[8px] sm:text-[9px] font-extrabold uppercase text-muted-foreground block break-words">
                  Valor personal estimado
                </span>
                <span className="text-sm sm:text-xl font-black text-foreground block break-words">
                  {formatCurrency(evalResultB?.totalMonetaryValue || 0)}/año
                </span>

                {/* Net Delta position B vs position A */}
                {evalResultA && evalResultB && (
                  <div className="mt-1">
                    {(() => {
                      const delta = evalResultB.totalMonetaryValue - evalResultA.totalMonetaryValue;
                      const pct = evalResultA.totalMonetaryValue > 0
                        ? Math.round((delta / evalResultA.totalMonetaryValue) * 100)
                        : 0;
                      return (
                        <span
                          className={`text-[9px] sm:text-xs font-black px-1.5 py-0.5 rounded inline-block break-words ${
                            delta >= 0
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          Dif: {delta >= 0 ? "+" : ""}{formatCurrency(delta)}/año ({pct >= 0 ? "+" : ""}{pct}%)
                        </span>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* PARALLEL CONCEPT-BY-CONCEPT COMPARISON MATRIX */}
          <div className="space-y-4">
            {groupedConcepts.map(({ group, concepts: groupConcepts }) => {
              // Collapsed by default unless explicitly opened (false)
              const isCollapsed = collapsedGroups[group.id] !== false;
              return (
              <div key={group.id} className="bg-card rounded-2xl border border-border overflow-hidden">
                {/* Group Section Header */}
                <div className="bg-muted/60 px-3 py-2 sm:px-4 sm:py-2.5 border-b border-border flex items-center justify-between gap-2">
                  <div className="min-w-0 pr-1">
                    <h3 className="text-xs font-black uppercase tracking-wider text-foreground break-words leading-tight">
                      {group.name}{" "}
                      <span className="text-[10px] font-extrabold text-muted-foreground uppercase whitespace-nowrap">
                        ({groupConcepts.length})
                      </span>
                    </h3>
                  </div>

                  <button
                    onClick={() => toggleGroupCollapse(group.id)}
                    className="shrink-0 whitespace-nowrap px-2 py-1 rounded-md bg-card hover:bg-muted text-foreground text-[10px] font-black uppercase border border-border cursor-pointer transition"
                  >
                    {isCollapsed ? "Ver conceptos" : "Ocultar conceptos"}
                  </button>
                </div>

                {/* Concept Rows - Strict Parallel Alignment */}
                {!isCollapsed && (
                <div className="divide-y divide-border/60">
                  {groupConcepts.map((concept) => {
                    const valA = selectedOfferA ? objectiveValue(concept, selectedOfferA) : undefined;
                    const noteA = selectedOfferA?.conceptNotes?.[concept.id];
                    const monA = calculateConceptMonetaryValue(concept, valA);

                    const valB = selectedOfferB ? objectiveValue(concept, selectedOfferB) : undefined;
                    const noteB = selectedOfferB?.conceptNotes?.[concept.id];
                    const monB = calculateConceptMonetaryValue(concept, valB);

                    const diffMon = monB - monA;

                    return (
                      <div key={concept.id} className="p-4 space-y-2">
                        {/* Row Header: Concept Title & Description */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-foreground">
                              {concept.name}
                            </span>
                            <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 bg-muted text-muted-foreground rounded-md border border-border">
                              {scoreModeNames[concept.scoreMode ?? "objective"]} · Peso {concept.weight}/10 {concept.optional ? "· Opcional" : ""}
                            </span>
                          </div>

                          {concept.description && (
                            <span className="text-[10px] text-muted-foreground font-semibold">
                              {concept.description}
                            </span>
                          )}
                        </div>

                        {/* STRICT PARALLEL 2-COLUMN LAYOUT */}
                        <div className="grid grid-cols-2 gap-2 sm:gap-3 text-xs">
                          {/* Left Column: Position 1 Value */}
                          <div
                            className={`rounded-xl p-2 sm:p-3 border space-y-1 ${
                              valA !== undefined && valA !== null && valA !== 0 && valA !== false
                                ? "bg-muted/30 border-border"
                                : "bg-muted/10 border-border/40 opacity-70"
                            }`}
                          >
                            <div className="text-[9px] font-extrabold uppercase text-muted-foreground flex justify-between">
                              <span>{selectedOfferA?.title}</span>
                              <span className="font-semibold text-muted-foreground/80">Puesto #1</span>
                            </div>

                            <div className="flex justify-between items-center font-black text-foreground pt-0.5">
                              <span className="text-muted-foreground font-semibold text-[11px]">Valor:</span>
                              <span
                                className={
                                  valA !== undefined && valA !== null && valA !== 0 && valA !== false
                                    ? "text-foreground"
                                    : "text-muted-foreground/80 italic font-medium"
                                }
                              >
                                {concept.scoreMode === "personal" ? "—" : concept.objectiveSource==="fuel" && typeof valA==="number" ? formatCurrency(valA) + "/año" : formatValue(concept, valA)}
                              </span>
                            </div>

                            {concept.scoreMode && concept.scoreMode!=="objective" && <div>Opinión: {selectedOfferA?.personalScores?.[concept.id] ?? "—"} / 10</div>}
                            {selectedOfferA && <div className="text-muted-foreground">Nota: {conceptScore(concept,selectedOfferA)?.toFixed(1) ?? (concept.optional?"No puntúa":"Pendiente")}</div>}
                            {monA > 0 && concept.unit !== "EUR_YEAR" && (
                              <div className="flex justify-between items-center font-bold text-emerald-600 dark:text-emerald-400 text-[11px]">
                                <span>Aporte Percibido:</span>
                                <span>+{formatCurrency(monA)}/año</span>
                              </div>
                            )}

                            {noteA ? (
                              <p className="text-[10px] font-normal text-muted-foreground italic bg-background/60 p-1.5 rounded-md border border-border/40 mt-1">
                                "{noteA}"
                              </p>
                            ) : (
                              <span className="text-[9px] text-muted-foreground/60 italic block pt-0.5">
                                Sin nota de justificación
                              </span>
                            )}
                          </div>

                          {/* Right Column: Position 2 Value */}
                          <div
                            className={`rounded-xl p-2 sm:p-3 border space-y-1 ${
                              valB !== undefined && valB !== null && valB !== 0 && valB !== false
                                ? "bg-primary/5 border-primary/30"
                                : "bg-muted/10 border-border/40 opacity-70"
                            }`}
                          >
                            <div className="text-[9px] font-extrabold uppercase text-muted-foreground flex justify-between">
                              <span>{selectedOfferB?.title}</span>
                              <span className="font-semibold text-primary">Puesto #2</span>
                            </div>

                            <div className="flex justify-between items-center font-black text-foreground pt-0.5">
                              <span className="text-muted-foreground font-semibold text-[11px]">Valor:</span>
                              <span
                                className={
                                  valB !== undefined && valB !== null && valB !== 0 && valB !== false
                                    ? "text-foreground"
                                    : "text-muted-foreground/80 italic font-medium"
                                }
                              >
                                {concept.scoreMode === "personal" ? "—" : concept.objectiveSource==="fuel" && typeof valB==="number" ? formatCurrency(valB) + "/año" : formatValue(concept, valB)}
                              </span>
                            </div>

                            {concept.scoreMode && concept.scoreMode!=="objective" && <div>Opinión: {selectedOfferB?.personalScores?.[concept.id] ?? "—"} / 10</div>}
                            {selectedOfferB && <div className="text-muted-foreground">Nota: {conceptScore(concept,selectedOfferB)?.toFixed(1) ?? (concept.optional?"No puntúa":"Pendiente")}</div>}
                            {monB > 0 && concept.unit !== "EUR_YEAR" && (
                              <div className="flex justify-between items-center font-bold text-emerald-600 dark:text-emerald-400 text-[11px]">
                                <span>Aporte Percibido:</span>
                                <span>+{formatCurrency(monB)}/año</span>
                              </div>
                            )}

                            {noteB ? (
                              <p className="text-[10px] font-normal text-muted-foreground italic bg-background/60 p-1.5 rounded-md border border-border/40 mt-1">
                                "{noteB}"
                              </p>
                            ) : (
                              <span className="text-[9px] text-muted-foreground/60 italic block pt-0.5">
                                Sin nota de justificación
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Delta / Difference line below parallel cards */}
                        {diffMon !== 0 && concept.unit !== "EUR_YEAR" && (
                          <div className="text-right text-[11px] font-black pt-1">
                            <span
                              className={`px-2 py-0.5 rounded-md ${
                                diffMon > 0
                                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                  : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              Diferencia en {concept.name}: {diffMon > 0 ? "+" : ""}{formatCurrency(diffMon)}/año a favor de {diffMon > 0 ? selectedOfferB?.title : selectedOfferA?.title}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            );
            })}

            {/* Commute Car Expense Comparison Item */}
            {(commuteCostA > 0 || commuteCostB > 0) && (
              <div className="bg-card rounded-2xl border border-rose-500/30 p-4 space-y-3">
                <div className="flex justify-between items-center border-b border-border pb-2">
                  <h3 className="text-xs font-black uppercase text-rose-600 dark:text-rose-400">
                    Desplazamiento en Coche (Gasto Anual de Combustible)
                  </h3>
                  <span className="text-[10px] font-extrabold uppercase text-muted-foreground">
                    Gasto Deducido
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:gap-3 text-xs">
                  <div className="bg-rose-500/10 p-2 sm:p-3 rounded-xl border border-rose-500/20 space-y-1">
                    <div className="font-extrabold uppercase text-[9px] text-muted-foreground">
                      {selectedOfferA?.title}:
                    </div>
                    <div className="text-base font-black text-rose-600 dark:text-rose-400">
                      -{formatCurrency(commuteCostA)}/año
                    </div>
                    <span className="text-[10px] text-muted-foreground font-semibold block">
                      {selectedOfferA?.commuteKmOneWay || 0} km ida • {selectedOfferA?.commuteFuelL100 || 0} L/100km @ {selectedOfferA?.fuelPriceEurL || 0} €/L
                    </span>
                  </div>

                  <div className="bg-rose-500/10 p-2 sm:p-3 rounded-xl border border-rose-500/20 space-y-1">
                    <div className="font-extrabold uppercase text-[9px] text-muted-foreground">
                      {selectedOfferB?.title}:
                    </div>
                    <div className="text-base font-black text-rose-600 dark:text-rose-400">
                      -{formatCurrency(commuteCostB)}/año
                    </div>
                    <span className="text-[10px] text-muted-foreground font-semibold block">
                      {selectedOfferB?.commuteKmOneWay || 0} km ida • {selectedOfferB?.commuteFuelL100 || 0} L/100km @ {selectedOfferB?.fuelPriceEurL || 0} €/L
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: OVERVIEW CARDS FOR ALL OFFERS                                      */}
      {/* ========================================================================= */}
      {activeTab === "all_offers" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {evaluationResults.map((result) => {
            const offerObj = offers.find((o) => o.id === result.offerId);
            const isCurrent = result.isCurrent;
            const isWinner = result.rank === 1 && !isCurrent && evaluationResults.filter(r=>r.rank===1).length===1 && evaluationResults.filter(r=>r.rank!==null).length>1;
            const commuteCost = offerObj ? calculateCommuteAnnualExpense(offerObj) : 0;

            return (
              <div
                key={result.offerId}
                className={`bg-card rounded-2xl border p-4 shadow-2xs flex flex-col justify-between transition-all ${
                  isWinner
                    ? "border-primary/60 ring-2 ring-primary/20"
                    : isCurrent
                    ? "border-emerald-500/50"
                    : "border-border"
                }`}
              >
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                        isCurrent
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                          : isWinner
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground border border-border"
                      }`}
                    >
                      {isCurrent
                        ? "[PUESTO ACTUAL - BASE]"
                        : isWinner
                        ? "[RECOMENDADO #1]"
                        : result.rank!==null ? `[OFERTA #${result.rank}]` : "[SIN CLASIFICAR]"}
                    </span>

                    <span className="text-xs font-black text-primary">
                      {result.compositeScore ?? "—"} / 100 {result.missingRequired ? "(provisional)" : ""}
                    </span>
                  </div>

                  <h3 className="text-base font-black text-foreground truncate">
                    {result.offerTitle}
                  </h3>
                  <p className="text-xs font-bold text-muted-foreground truncate mb-3">
                    {result.company} • {formatModalityText(offerObj)}
                  </p>

                  <div className="bg-muted/40 rounded-xl p-3 border border-border/60 mb-3 text-center">
                    <span className="text-[9px] font-extrabold text-muted-foreground uppercase block">
                      Valor personal estimado
                    </span>
                    <div className="text-xl font-black text-foreground mt-0.5">
                      {formatCurrency(result.totalMonetaryValue)}
                      <span className="text-xs font-bold text-muted-foreground">/año</span>
                    </div>

                    {!isCurrent && (
                      <div
                        className={`mt-1.5 text-xs font-black px-2 py-0.5 rounded-md inline-block ${
                          result.deltaMonetaryVsCurrent >= 0
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {result.deltaMonetaryVsCurrent >= 0 ? "+" : ""}
                        {formatCurrency(result.deltaMonetaryVsCurrent)}/año ({result.deltaPercentVsCurrent > 0 ? "+" : ""}
                        {result.deltaPercentVsCurrent}%)
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 text-xs">
                    {(result.missingRequired>0||result.missingOptional>0)&&<p className="text-muted-foreground">{result.missingRequired} obligatorios pendientes · {result.missingOptional} opcionales sin puntuar</p>}
                    {result.groupResults.map((group) => {
                      return (
                        <div key={group.groupId} className="flex justify-between py-0.5 border-b border-border/40">
                          <span className="text-muted-foreground font-semibold truncate pr-2">{group.groupName}</span>
                          <span className="font-bold text-foreground">{group.score100 ?? "—"}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-border flex justify-between items-center">
                  <button
                    onClick={() => {
                      setOfferIdB(result.offerId);
                      setActiveTab("comparison");
                    }}
                    className="text-xs font-bold text-primary hover:underline cursor-pointer uppercase"
                  >
                    Comparar en 2 Columnas
                  </button>
                  <button
                    onClick={() => handleOpenOfferModal(offerObj)}
                    className="text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer uppercase"
                  >
                    Editar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: OFFERS MANAGEMENT                                                 */}
      {/* ========================================================================= */}
      {activeTab === "offers_crud" && (
        <div className="bg-card rounded-2xl border border-border p-4 space-y-4">
          <div className="flex justify-between items-center border-b border-border pb-3">
            <div>
              <h2 className="text-sm font-black uppercase text-foreground">
                Gestión de Puestos y Ofertas
              </h2>
              <p className="text-xs text-muted-foreground font-semibold">
                Añade o edita los parámetros, desplazamiento en coche y justificaciones
              </p>
            </div>
            <button
              onClick={() => handleOpenOfferModal()}
              className="px-3.5 py-1.5 bg-primary text-primary-foreground font-black text-xs rounded-xl hover:bg-primary-hover transition cursor-pointer uppercase"
            >
              + Nueva Oferta
            </button>
          </div>

          <div className="divide-y divide-border/60">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-foreground">{offer.title}</h3>
                    {offer.isCurrent && (
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-md border border-emerald-500/30">
                        [PUESTO ACTUAL BASE]
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-muted-foreground">
                    {offer.company} • {formatModalityText(offer)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenOfferModal(offer)}
                    className="px-3 py-1.5 rounded-lg bg-muted text-foreground text-xs font-black hover:bg-muted/80 border border-border cursor-pointer uppercase"
                  >
                    Editar
                  </button>
                  {!offer.isCurrent && (
                    <button
                      onClick={() => handleDeleteOffer(offer.id)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-black hover:bg-rose-500/20 border border-rose-500/20 cursor-pointer uppercase"
                    >
                      Borrar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: WEIGHTS & CONCEPT SETTINGS (GROUPED BY SECTION)                    */}
      {/* ========================================================================= */}
      {activeTab === "settings" && (
        <div className="bg-card rounded-2xl border border-border p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <h2 className="text-sm font-black uppercase text-foreground">
                Plantilla de evaluación
              </h2>
              <p className="text-xs text-muted-foreground font-semibold">
                Crea tu plantilla una vez. Los pesos y las escalas se aplican a todas las ofertas.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleOpenGroupModal()}
                className="px-3 py-1.5 bg-muted text-foreground font-black text-xs rounded-xl hover:bg-muted/80 border border-border transition cursor-pointer uppercase shrink-0"
              >
                + Nuevo Grupo
              </button>
              <button
                onClick={() => handleOpenConceptModal()}
                className="px-3 py-1.5 bg-primary text-primary-foreground font-black text-xs rounded-xl hover:bg-primary-hover transition cursor-pointer uppercase shrink-0"
              >
                + Nuevo Concepto
              </button>
            </div>
          </div>

          {/* Render Groups and their corresponding Concepts */}
          <div className="space-y-4">
            {groups.map((group) => {
              const groupConcepts = concepts.filter((c) => c.groupId === group.id);
              const isCollapsed = collapsedSettingsGroups[group.id] !== false;

              return (
                <div key={group.id} className="bg-card rounded-2xl border border-border overflow-hidden">
                  {/* Group Header */}
                  <div className="bg-muted/60 p-3 sm:p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-foreground">
                          {group.name}
                        </h3>
                        <span className="text-[10px] font-extrabold text-muted-foreground uppercase whitespace-nowrap bg-muted px-1.5 py-0.5 rounded border border-border">
                          {groupConcepts.length} {groupConcepts.length === 1 ? "concepto" : "conceptos"} · Peso {group.weight ?? 1}
                        </span>
                      </div>
                      {group.description && (
                        <p className="text-[10px] sm:text-xs text-muted-foreground font-semibold mt-0.5">
                          {group.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap sm:shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-border/40">
                      <button onClick={()=>handleOpenConceptModal(undefined,group.id)} className="px-2 py-1 rounded-md bg-primary/10 text-primary text-xs font-bold cursor-pointer">+ Concepto</button>
                      <button
                        onClick={() => toggleSettingsGroupCollapse(group.id)}
                        className="px-2 py-1 rounded-md bg-card hover:bg-muted text-foreground text-[10px] font-black uppercase border border-border cursor-pointer transition"
                      >
                        {isCollapsed ? "Ver conceptos" : "Ocultar conceptos"}
                      </button>
                      <button
                        onClick={() => handleOpenGroupModal(group)}
                        className="px-2 py-1 rounded-md bg-card hover:bg-muted text-foreground text-[10px] font-black uppercase border border-border cursor-pointer transition"
                      >
                        Editar Grupo
                      </button>
                      <button
                        onClick={() => handleDeleteGroup(group.id)}
                        className="px-2 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[10px] font-black uppercase border border-rose-500/20 cursor-pointer transition"
                      >
                        Borrar
                      </button>
                    </div>
                  </div>

                  {/* Group Concepts List */}
                  {!isCollapsed && (
                    groupConcepts.length > 0 ? (
                      <div className="divide-y divide-border/60 p-2 sm:p-3 space-y-2">
                      {groupConcepts.map((concept) => (
                        <div
                          key={concept.id}
                          className="bg-muted/20 rounded-xl p-3 border border-border/60 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-black text-foreground">{concept.name}</h4>
                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 bg-muted text-muted-foreground rounded border border-border">
                                {scoreModeNames[concept.scoreMode ?? "objective"]} · Peso {concept.weight}{concept.optional ? " · Opcional" : ""}
                              </span>
                            </div>
                            {concept.description && (
                              <p className="text-[11px] text-muted-foreground font-semibold">
                                {concept.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                            <div className="pt-3 md:pt-0 flex gap-1">
                              <button
                                onClick={() => handleOpenConceptModal(concept)}
                                className="px-2 py-1 bg-card hover:bg-muted text-foreground font-extrabold rounded-lg border border-border text-[10px] uppercase cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                onClick={() => handleDeleteConcept(concept.id)}
                                className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 font-extrabold rounded-lg border border-rose-500/20 text-[10px] uppercase cursor-pointer"
                              >
                                Borrar
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 text-center text-xs text-muted-foreground italic font-medium">
                      No hay conceptos en este grupo. Asigna o crea un nuevo concepto para este grupo.
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: POSITION PICKER A                                                 */}
      {/* ========================================================================= */}
      {showPickerA && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-card rounded-2xl border border-border p-4 max-w-md w-full space-y-3 shadow-xl text-xs">
            <div className="flex justify-between items-center border-b border-border pb-2">
              <h3 className="text-xs font-black uppercase text-foreground">
                Seleccionar Puesto #1 (Base / Izquierda)
              </h3>
              <button
                onClick={() => setShowPickerA(false)}
                className="px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-black cursor-pointer uppercase text-[10px]"
              >
                Cerrar
              </button>
            </div>

            <div className="space-y-1.5 max-h-[60dvh] overflow-y-auto pr-1">
              {offers.map((offer) => {
                const isSelected = offer.id === offerIdA;
                return (
                  <button
                    key={`pick_a_${offer.id}`}
                    onClick={() => {
                      setOfferIdA(offer.id);
                      setShowPickerA(false);
                    }}
                    className={`w-full p-2.5 rounded-xl border text-left transition cursor-pointer flex justify-between items-center ${
                      isSelected
                        ? "bg-muted text-foreground border-primary font-black shadow-2xs"
                        : "bg-background/60 text-muted-foreground border-border hover:border-muted-foreground/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-foreground">{offer.title}</span>
                        {offer.isCurrent && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-md">
                            [ACTUAL]
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-semibold text-muted-foreground">
                        {offer.company} • {formatModalityText(offer)}
                      </p>
                    </div>

                    {isSelected && (
                      <span className="text-[9px] font-black uppercase text-primary px-2 py-0.5 bg-primary/10 rounded-md shrink-0">
                        ACTIVO
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: POSITION PICKER B                                                 */}
      {/* ========================================================================= */}
      {showPickerB && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-card rounded-2xl border border-border p-4 max-w-md w-full space-y-3 shadow-xl text-xs">
            <div className="flex justify-between items-center border-b border-border pb-2">
              <h3 className="text-xs font-black uppercase text-primary">
                Seleccionar Puesto #2 (Comparar / Derecha)
              </h3>
              <button
                onClick={() => setShowPickerB(false)}
                className="px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-black cursor-pointer uppercase text-[10px]"
              >
                Cerrar
              </button>
            </div>

            <div className="space-y-1.5 max-h-[60dvh] overflow-y-auto pr-1">
              {offers.map((offer) => {
                const isSelected = offer.id === offerIdB;
                return (
                  <button
                    key={`pick_b_${offer.id}`}
                    onClick={() => {
                      setOfferIdB(offer.id);
                      setShowPickerB(false);
                    }}
                    className={`w-full p-2.5 rounded-xl border text-left transition cursor-pointer flex justify-between items-center ${
                      isSelected
                        ? "bg-primary/10 text-foreground border-primary font-black shadow-2xs"
                        : "bg-background/60 text-muted-foreground border-border hover:border-muted-foreground/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-foreground">{offer.title}</span>
                        {offer.isCurrent && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-md">
                            [ACTUAL]
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-semibold text-muted-foreground">
                        {offer.company} • {formatModalityText(offer)}
                      </p>
                    </div>

                    {isSelected && (
                      <span className="text-[9px] font-black uppercase text-primary px-2 py-0.5 bg-primary/15 rounded-md shrink-0">
                        ACTIVO
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDIT / ADD OFFER WITH CAR COMMUTE CALCULATOR                       */}
      {/* ========================================================================= */}
      {showOfferModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-card rounded-2xl border border-border p-5 max-w-2xl w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-xl text-xs">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h3 className="text-base font-black text-foreground">
                {editingOffer ? "Editar Datos del Puesto" : "Nueva Oferta de Empleo"}
              </h3>
              <button
                onClick={() => setShowOfferModal(false)}
                className="px-2.5 py-1 rounded-lg bg-muted text-muted-foreground font-black cursor-pointer uppercase"
              >
                Cerrar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Título del Puesto *
                </label>
                <input
                  type="text"
                  placeholder="Ej. Software Engineer"
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground"
                />
              </div>

              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Empresa *
                </label>
                <input
                  type="text"
                  placeholder="Ej. Tech Company"
                  value={offerCompany}
                  onChange={(e) => setOfferCompany(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground"
                />
              </div>

              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Ciudad / Sede
                </label>
                <input
                  type="text"
                  placeholder="Ej. Madrid, Barcelona..."
                  value={offerLocation}
                  onChange={(e) => setOfferLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground"
                />
              </div>

              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Modalidad de Trabajo *
                </label>
                <select
                  value={offerWorkModality}
                  onChange={(e) => handleModalityChange(e.target.value as WorkModality)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground cursor-pointer"
                >
                  <option value="presencial">100% Presencial (5d oficina)</option>
                  <option value="hibrido">Híbrido (Oficina + Teletrabajo)</option>
                  <option value="remoto">100% Remoto (0d oficina)</option>
                </select>
              </div>

              {/* Hybrid Days Selector */}
              {offerWorkModality === "hibrido" && (
                <div className="sm:col-span-2 bg-muted/30 p-3 rounded-xl border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block font-black text-foreground uppercase text-xs mb-0.5">
                      Días de Oficina a la Semana:
                    </label>
                    <span className="text-[10px] text-muted-foreground font-semibold block">
                      Determina los viajes presenciales y auto-calcula los días de teletrabajo.
                    </span>
                  </div>

                  <select
                    value={offerOfficeDays}
                    onChange={(e) => handleOfficeDaysChange(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-xl border border-border bg-background font-black text-foreground cursor-pointer text-xs shrink-0"
                  >
                    <option value={1}>1 día oficina / 4 días teletrabajo</option>
                    <option value={2}>2 días oficina / 3 días teletrabajo</option>
                    <option value={3}>3 días oficina / 2 días teletrabajo</option>
                    <option value={4}>4 días oficina / 1 día teletrabajo</option>
                  </select>
                </div>
              )}

              <div className="sm:col-span-2 flex items-center pt-2">
                <label className="flex items-center gap-2 font-black text-emerald-600 dark:text-emerald-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offerIsCurrent}
                    onChange={(e) => setOfferIsCurrent(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  ¿Es tu puesto de trabajo actual? (Punto de partida)
                </label>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 font-bold">
                Horas de trabajo al año
                <input type="number" min={1} max={8760} step="any" placeholder="Opcional"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  value={offerAnnualHours} onChange={(e) => setOfferAnnualHours(e.target.value)} />
              </label>
              <label className="grid gap-1 font-bold">
                Días trabajados al año
                <input type="number" min={1} max={366} placeholder="Opcional"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  value={offerAnnualDays} onChange={(e) => setOfferAnnualDays(e.target.value)} />
              </label>
              <p className="text-[11px] text-muted-foreground sm:col-span-2">
                Usa el calendario laboral del puesto. No incluyas vacaciones, festivos ni trayectos.
              </p>
            </div>

            {/* DEDICATED CAR COMMUTE CALCULATOR SECTION */}
            <div className="bg-muted/40 p-3 rounded-xl border border-border space-y-2">
              <div className="flex justify-between items-center">
                <h4 className="font-black uppercase text-foreground text-xs">
                  Cálculo de Desplazamiento en Coche (Gasolina / Diésel):
                </h4>
                {liveCommuteCost > 0 && (
                  <span className="text-xs font-black text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-md border border-rose-500/20">
                    Gasto Combustible: -{formatCurrency(liveCommuteCost)}/año
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-0.5">
                    Distancia Ida (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offerCommuteKm}
                    onChange={(e) => setOfferCommuteKm(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background font-bold text-foreground text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-0.5">
                    Consumo (L/100km)
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    value={offerCommuteFuelL100}
                    onChange={(e) => setOfferCommuteFuelL100(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background font-bold text-foreground text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-muted-foreground uppercase mb-0.5">
                    Precio Combustible (€/L)
                  </label>
                  <input
                    type="number"
                    step={0.01}
                    min={0}
                    value={offerFuelPriceEurL}
                    onChange={(e) => setOfferFuelPriceEurL(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background font-bold text-foreground text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Concept Values & Per-Concept Justification Notes */}
            <div className="pt-2 border-t border-border space-y-3">
              <h4 className="font-black uppercase text-foreground">
                Evaluación por grupos
              </h4>

              <label className="block space-y-1"><span>Notas de la oferta</span>
                <textarea className={inputStyle} rows={2} value={offerNotes} onChange={e=>setOfferNotes(e.target.value)} />
              </label>
              {groups.map((group, index) => {
                const criteria = concepts.filter(c=>c.groupId===group.id);
                if (!criteria.length) return null;
                return <details key={group.id} open={index===0 || undefined} className="rounded-xl border border-border bg-muted/30 p-3">
                  <summary className="font-black cursor-pointer">{group.name} · {criteria.length}</summary>
                  <div className="space-y-2 pt-2">{criteria.map(c=><div key={c.id} className="bg-card rounded-xl border border-border p-3 space-y-2">
                    <div><strong>{c.name}</strong>{c.optional&&<span className="ml-2 text-muted-foreground">Opcional</span>}</div>
                    {c.description&&<p className="text-muted-foreground">{c.description}</p>}
                    <div className="grid gap-2 sm:grid-cols-2">
                      {c.scoreMode!=="personal"&&(c.objectiveSource==="fuel"?
                        <p className="rounded-lg bg-muted p-2">Combustible: {offerWorkModality==="remoto"||offerOfficeDays===0? "0 €/año":offerCommuteKm===""?"Pendiente de kilómetros":formatCurrency(liveCommuteCost)+" /año"}</p>:
                        <label className="block space-y-1"><span>{c.name} ({c.unit==="CUSTOM"?c.customUnit:unitNames[c.unit]})</span>
                          {c.unit==="BOOLEAN"?<select className={inputStyle} value={offerValues[c.id]===undefined?"":String(!!offerValues[c.id])} onChange={e=>{
                            const v=e.target.value;setOfferValues(previous=>{const next={...previous};if(v==="")delete next[c.id];else next[c.id]=v==="true";return next});
                          }}><option value="">Sin dato</option><option value="true">Sí</option><option value="false">No</option></select>:
                          <input className={inputStyle} type="number" step="any" value={Number.isFinite(offerValues[c.id])?Number(offerValues[c.id]):""} onChange={e=>{
                            const v=e.target.value;setOfferValues(previous=>{const next={...previous};if(v==="")delete next[c.id];else next[c.id]=Number(v);return next});
                          }}/>}
                        </label>)}
                      {c.scoreMode&&c.scoreMode!=="objective"&&<label className="block space-y-1"><span>{c.name}: mi valoración (0–10)</span>
                        <input className={inputStyle} type="number" min={0} max={10} step="any" value={offerPersonalScores[c.id]??""} onChange={e=>{
                          const v=e.target.value;setOfferPersonalScores(previous=>{const next={...previous};if(v==="")delete next[c.id];else if(Number(v)>=0&&Number(v)<=10)next[c.id]=Number(v);return next});
                        }}/>
                      </label>}
                    </div>
                    <label className="block space-y-1"><span className="text-muted-foreground">Comentario (opcional)</span>
                      <input className={inputStyle} value={offerConceptNotes[c.id]??""} onChange={e=>setOfferConceptNotes(old=>({...old,[c.id]:e.target.value}))}/>
                    </label>
                  </div>)}</div>
                </details>;
              })}
            </div>

            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <button
                onClick={() => setShowOfferModal(false)}
                className="px-4 py-2 rounded-xl bg-muted text-foreground font-bold cursor-pointer uppercase"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveOffer}
                className="px-5 py-2 rounded-xl bg-primary text-primary-foreground font-black cursor-pointer uppercase"
              >
                Guardar Puesto
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT GROUP                                                  */}
      {/* ========================================================================= */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-card rounded-2xl border border-border p-5 max-w-md w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-xl text-xs">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h3 className="text-base font-black text-foreground">
                {editingGroup ? "Editar Grupo" : "Nuevo Grupo de Conceptos"}
              </h3>
              <button
                onClick={() => setShowGroupModal(false)}
                className="px-2.5 py-1 rounded-lg bg-muted text-muted-foreground font-black cursor-pointer uppercase"
              >
                Cerrar
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Nombre del Grupo *
                </label>
                <input
                  type="text"
                  placeholder="Ej. Retribución Directa / Beneficios"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground"
                />
              </div>

              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  placeholder="Descripción o propósito del grupo"
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-semibold text-foreground"
                />
              </div>
            </div>

            <label className="block space-y-1">
              <span className="font-bold">Peso del grupo (0–10)</span>
              <input className={inputStyle} type="number" min={0} max={10} value={groupWeight} onChange={e=>setGroupWeight(Number(e.target.value))}/>
              <span className="text-muted-foreground">1 = peso normal; 0 = no puntúa.</span>
            </label>
            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <button
                onClick={() => setShowGroupModal(false)}
                className="px-4 py-2 rounded-xl bg-muted text-foreground font-bold cursor-pointer uppercase"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveGroup}
                className="px-5 py-2 rounded-xl bg-primary text-primary-foreground font-black cursor-pointer uppercase"
              >
                Guardar Grupo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT CONCEPT                                                */}
      {/* ========================================================================= */}
      {showConceptModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-card rounded-2xl border border-border p-5 max-w-lg w-full max-h-[90dvh] overflow-y-auto space-y-4 shadow-xl text-xs">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h3 className="text-base font-black text-foreground">
                {editingConcept ? "Editar Concepto" : "Nuevo Concepto de Evaluación"}
              </h3>
              <button
                onClick={() => setShowConceptModal(false)}
                className="px-2.5 py-1 rounded-lg bg-muted text-muted-foreground font-black cursor-pointer uppercase"
              >
                Cerrar
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Grupo *
                </label>
                <select
                  aria-label="Grupo del concepto"
                  value={conceptGroupId}
                  onChange={(e) => setConceptGroupId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground cursor-pointer"
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Nombre del Concepto *
                </label>
                <input
                  type="text"
                  placeholder="Ej. Cheque Guardería / Tarjeta Transportes"
                  aria-label="Nombre del concepto"
                  value={conceptName}
                  onChange={(e) => setConceptName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-bold text-foreground"
                />
              </div>

              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  placeholder="Explicación del concepto"
                  value={conceptDescription}
                  onChange={(e) => setConceptDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background font-semibold text-foreground"
                />
              </div>

              <ScoringFields concept={makeConcept()} update={patch=>setScoring(current=>({...current,...patch}))} />
            </div>

            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <button
                onClick={() => setShowConceptModal(false)}
                className="px-4 py-2 rounded-xl bg-muted text-foreground font-bold cursor-pointer uppercase"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveConcept}
                className="px-5 py-2 rounded-xl bg-primary text-primary-foreground font-black cursor-pointer uppercase"
              >
                Guardar Concepto
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
