"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { DecisionSummary } from "./DecisionSummary";
import { BriefcaseBusiness, SlidersHorizontal, ArrowLeftRight, Plus } from "lucide-react";
import { Editor, Fold, compactButton, primaryButton } from "./OfferLayout";
import { PointsBreakdown, ScoreLabel, pointsText } from "./PointsBreakdown";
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
  templateWeights,
} from "./initialData";

type ActiveTab = "comparison" | "offers_crud" | "settings";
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

  // Granular Filter State
  const [filterScope, setFilterScope] = useState<FilterScope>("all");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("all");
  const [selectedConceptId, setSelectedConceptId] = useState<string>("all");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [collapsedSettingsGroups, setCollapsedSettingsGroups] = useState<Record<string, boolean>>({});

  const toggleGroupCollapse = (id: string) => setCollapsedGroups(previous => previous[id]===false ? {} : {[id]:false});

  const toggleSettingsGroupCollapse = (id: string) => setCollapsedSettingsGroups(previous => previous[id]===false ? {} : {[id]:false});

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
  const [conceptSection,setConceptSection]=useState<"data"|"points">("data");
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
  const [showGroupWeights,setShowGroupWeights]=useState(false);
  const [weightDraft,setWeightDraft]=useState<Record<string,number>>({});
  const [editingGroup, setEditingGroup] = useState<ConceptGroup | null>(null);
  const [groupName, setGroupName] = useState<string>("");
  const [groupDescription, setGroupDescription] = useState<string>("");
  const [groupColor, setGroupColor] = useState<string>("emerald");

  const go = (next: ActiveTab) => {
    setActiveTab(next);
    window.scrollTo({top:0,behavior:"instant"});
  };
  useEffect(()=>{
    if(!showOfferModal&&!showConceptModal&&!showGroupModal&&!showGroupWeights)return;
    const before=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{document.body.style.overflow=before;};
  },[showOfferModal,showConceptModal,showGroupModal,showGroupWeights]);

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

  const weights = useMemo(()=>templateWeights(concepts,groups),[concepts,groups]);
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
      (document.querySelector("dialog[open] details") as HTMLDetailsElement | null)?.setAttribute("open", "");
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
    setConceptSection("data");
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
    if (!next.name || !groups.some(g=>g.id===next.groupId)) {setConceptSection("data");return alert("Introduce un nombre y elige un grupo.");}
    const [zero,ten] = scoreScale(next);
    if (next.scoreMode !== "personal" && (!Number.isFinite(zero)||!Number.isFinite(ten)||zero===ten)) {setConceptSection("points");return alert("La escala debe tener dos valores distintos.");}
    if (!Number.isFinite(next.weight)||next.weight<0||next.weight>10||(next.personalWeight!==undefined&&(next.personalWeight<0||next.personalWeight>100))||(next.bonusPoints!==undefined&&(!Number.isFinite(next.bonusPoints)||next.bonusPoints<0||next.bonusPoints>20))) {setConceptSection("points");return alert("Revisa el peso o los puntos extra.");}
    if (next.scoreMode!=="personal" && next.objectiveSource!=="fuel" && next.unit==="CUSTOM" && !next.customUnit?.trim()) {setConceptSection("data");return alert("Indica el nombre de la unidad.");}
    next.id = editingConcept?.id ?? `c_${crypto.randomUUID()}`;
    saveData(offers, editingConcept ? concepts.map(c=>c.id===next.id?next:c) : [...concepts,next], groups);
    setCollapsedSettingsGroups({[next.groupId]:false});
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
      weight: Math.max(0, Math.min(100, groupWeight)),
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
        return `${num.toLocaleString("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:2})}/año`;
      case "EUR_MONTH":
        return `${num.toLocaleString("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:2})}/mes`;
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
    <div className="w-full max-w-6xl mx-auto space-y-3 pb-5">
      <div className={`rounded-xl border border-border bg-card p-2.5 shadow-2xs items-center justify-between gap-2 flex-wrap sm:flex ${conflict||canRetry||(statusMessage&&statusMessage!=="Guardado"&&statusMessage!=="Guardando...")?"flex":"hidden"}`}>
        <div className="hidden sm:block">
          <span className="text-[10px] font-black uppercase tracking-widest text-primary">Evaluador de ofertas de empleo</span>
          <h1 className="text-lg font-black tracking-tight">Análisis y Comparativa de Empleo</h1>
        </div>
        <div className="flex items-center flex-wrap gap-2">
          {canRetry&&<button type="button" className={compactButton} onClick={()=>saveData(offers,concepts,groups)}>Reintentar guardado</button>}
          {conflict&&<>
            <button type="button" className={compactButton} onClick={downloadDraft}>Descargar borrador</button>
            <button type="button" className={compactButton} onClick={()=>{if(confirm("¿Abrir la versión de la nube y quitar el borrador local?")){localStorage.removeItem(localKey);window.location.reload();}}}>Recargar desde la nube</button>
          </>}
          {statusMessage&&<span role="status" className="text-[11px] font-bold text-muted-foreground">{statusMessage}</span>}
          <button type="button" onClick={()=>handleOpenOfferModal()} className={primaryButton+" hidden sm:inline-flex"}><Plus size={14} className="mr-1" aria-hidden="true"/> Oferta</button>
        </div>
      </div>

      <nav aria-label="Comparador" className="sticky top-9 z-30 grid grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs">
        {([{id:"offers_crud",label:"Mis ofertas",Icon:BriefcaseBusiness},{id:"comparison",label:"Comparar",Icon:ArrowLeftRight},{id:"settings",label:"Configuración",Icon:SlidersHorizontal}] as const).map(({id,label,Icon})=>(
          <button type="button" key={id} onClick={()=>go(id)} aria-current={activeTab===id?"page":undefined} className={`min-h-11 rounded-lg px-1 py-1 text-[11px] sm:text-sm font-bold flex flex-col sm:flex-row gap-0.5 sm:gap-2 items-center justify-center ${activeTab===id?"bg-primary/10 text-primary":"text-muted-foreground hover:bg-muted"}`}>
            <Icon size={15} aria-hidden="true"/>{label}
          </button>
        ))}
      </nav>

      {/* ========================================================================= */}
      {/* TAB 1: PARALLEL 2-COLUMN SIDE-BY-SIDE COMPARISON VIEW                      */}
      {/* ========================================================================= */}
      {activeTab === "comparison" && (
        <div className="space-y-2.5">
          <section aria-label="Resultado de la comparativa" className="bg-card rounded-xl border border-border p-2.5 sm:p-4">
            <div className="grid grid-cols-2 gap-2">
              {[{o:selectedOfferA,r:evalResultA,id:offerIdA,set:setOfferIdA,label:"Puesto de referencia"},{o:selectedOfferB,r:evalResultB,id:offerIdB,set:setOfferIdB,label:"Puesto a comparar"}].map(({o,r,id,set,label},i)=>(
                <div key={label} className={`min-w-0 rounded-xl border bg-muted/30 p-2.5 ${i===1?"border-primary/35":"border-border"}`}>
                  <label className="block min-w-0 text-[11px] font-bold text-muted-foreground">{label}
                    <select className="mt-1 mb-2 min-h-11 w-full rounded-lg border border-border bg-background px-2 text-sm font-bold text-foreground" value={id} onChange={e=>set(e.target.value)}>
                      {offers.map(offer=><option key={offer.id} value={offer.id}>{offer.isCurrent?"Actual · ":""}{offer.title} · {offer.company}</option>)}
                    </select>
                  </label>
                  <div className="leading-none"><ScoreLabel result={r}/></div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full bg-primary/75" style={{width:`${r?.compositeScore??0}%`}}/></div>
                  <p className="mt-1.5 text-xs font-bold text-foreground">{r?formatCurrency(r.totalMonetaryValue):"—"}<span className="font-normal text-muted-foreground"> / año estimado</span></p>
                  <p className="text-[11px] text-muted-foreground">{r?.missingRequired?`Provisional · ${r.missingRequired} pendientes`:r?.missingOptional?`${r.missingOptional} extras sin dato`:o?.company}</p>
                </div>
              ))}
            </div>
            {evalResultA&&evalResultB&&offerIdA!==offerIdB&&<p className="pt-2 px-1 text-xs text-muted-foreground">Diferencia en valor estimado: <strong className="text-foreground">{evalResultB.totalMonetaryValue-evalResultA.totalMonetaryValue>=0?"+":""}{formatCurrency(evalResultB.totalMonetaryValue-evalResultA.totalMonetaryValue)}/año</strong></p>}
          </section>
          {selectedOfferA&&selectedOfferB&&<Fold label="Salario, jornada y desplazamiento">
            <DecisionSummary offers={[selectedOfferA,selectedOfferB]} />
          </Fold>}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="font-black text-sm text-foreground">Desglose por grupos</h2>
          </div>
          <Fold label="Filtrar el desglose" meta={filterScope==="all"?"Todos":"Filtro activo"}>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-bold">Mostrar
                <select className={inputStyle} value={filterScope} onChange={e=>setFilterScope(e.target.value as FilterScope)}>
                  <option value="all">Todos los grupos</option><option value="group">Un grupo</option><option value="concept">Un concepto</option>
                </select>
              </label>
              {filterScope==="group"&&<label className="text-xs font-bold">Grupo
                <select className={inputStyle} value={selectedGroupId} onChange={e=>setSelectedGroupId(e.target.value)}>
                  <option value="all">Elige un grupo</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </label>}
              {filterScope==="concept"&&<label className="text-xs font-bold">Concepto
                <select className={inputStyle} value={selectedConceptId} onChange={e=>setSelectedConceptId(e.target.value)}>
                  <option value="all">Elige un concepto</option>{concepts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>}
            </div>
          </Fold>

          {/* PARALLEL CONCEPT-BY-CONCEPT COMPARISON MATRIX */}
          <div className="space-y-2">
            {groupedConcepts.map(({ group, concepts: groupConcepts }) => {
              // Collapsed by default unless explicitly opened (false)
              const isCollapsed = collapsedGroups[group.id] !== false;
              const pointsA=evalResultA?.groupResults.find(g=>g.groupId===group.id);
              const pointsB=evalResultB?.groupResults.find(g=>g.groupId===group.id);
              return (
              <div key={group.id} className="bg-card rounded-2xl border border-border overflow-hidden">
                <button type="button" aria-expanded={!isCollapsed} onClick={()=>toggleGroupCollapse(group.id)} className="w-full min-h-12 flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-muted/60">
                  <span className="min-w-0 font-bold text-sm break-words">{group.name}</span>
                  <span className="shrink-0 text-xs tabular-nums font-bold text-primary">
                    {pointsText(pointsA?.basePoints??null)} · {pointsText(pointsB?.basePoints??null)} / {pointsText(pointsA?.baseMax??pointsB?.baseMax??null)}
                    <span className="ml-1 text-muted-foreground" aria-hidden="true">{isCollapsed?"▾":"▴"}</span>
                  </span>
                </button>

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
                    const contributions=[pointsA,pointsB].map(g=>g?.criteria.find(c=>c.conceptId===concept.id));

                    return (
                      <div key={concept.id} className="p-4 space-y-2">
                        {/* Row Header: Concept Title & Description */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-foreground">
                              {concept.name}
                            </span>
                            <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 bg-muted text-muted-foreground rounded-md border border-border">
                              {scoreModeNames[concept.scoreMode ?? "objective"]} · {concept.optional?"Extra":`Peso ${concept.weight}/10`}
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
                            {contributions[0]&&<div className="text-xs font-bold text-primary">Aporta: {contributions[0].isExtra ? "+"+pointsText(contributions[0].points)+" extra" : pointsText(contributions[0].points)+" / "+pointsText(contributions[0].maxPoints)+" pt"}</div>}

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
                            {contributions[1]&&<div className="text-xs font-bold text-primary">Aporta: {contributions[1].isExtra ? "+"+pointsText(contributions[1].points)+" extra" : pointsText(contributions[1].points)+" / "+pointsText(contributions[1].maxPoints)+" pt"}</div>}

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
              <Fold label="Coste de combustible" meta="Desglose">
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
              </Fold>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* OFFERS: compact cards with the score and details on demand */}
      {activeTab==="offers_crud"&&<section aria-label="Mis ofertas" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-black text-foreground">Mis ofertas</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{offers.length} {offers.length===1?"puesto":"puestos"}</span>
            <button type="button" onClick={()=>handleOpenOfferModal()} className={primaryButton+" sm:hidden"}><Plus size={14} className="mr-1" aria-hidden="true"/> Oferta</button>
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
                  <p className="mt-0.5 text-xs text-muted-foreground break-words">{offer.company} · {formatModalityText(offer)}</p>
                  {offer.isCurrent&&<span className="inline-block mt-1 rounded bg-emerald-500/10 px-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Puesto actual</span>}
                </div>
                <div className="shrink-0 text-right">
                  <ScoreLabel result={result}/>
                  {!!result.missingRequired&&<p className="text-[11px] text-muted-foreground">Provisional</p>}
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 pb-2">
                <button type="button" onClick={()=>handleOpenOfferModal(offer)} className={compactButton}>Editar</button>
                <button type="button" onClick={()=>{setOfferIdB(offer.id);go("comparison");}} className={compactButton}>Comparar</button>
              </div>
              <details name="offer-cards" className="group/card border-t border-border/60 px-3">
                <summary className="flex items-center justify-between min-h-11 cursor-pointer list-none text-xs font-bold text-muted-foreground marker:hidden">Desglose de la nota<span aria-hidden="true" className="group-open/card:rotate-180">▾</span></summary>
                <div className="space-y-1.5 pb-3 text-xs">
                  <p>Valor estimado: <strong>{formatCurrency(result.totalMonetaryValue)}/año</strong></p>
                  {result.missingRequired>0&&<p>Pendientes: {result.missingRequired}</p>}
                  {result.missingOptional>0&&<p>Extras sin dato: {result.missingOptional}</p>}
                  <PointsBreakdown result={result} offer={offer} concepts={concepts} formatValue={formatValue} formatCurrency={formatCurrency}/>
                  {offer.notes&&<p className="break-words text-muted-foreground">{offer.notes}</p>}
                  {!offer.isCurrent&&<button type="button" className="min-h-10 text-rose-600 dark:text-rose-400 font-bold" onClick={()=>handleDeleteOffer(offer.id)}>Eliminar oferta</button>}
                </div>
              </details>
            </article>;
          })}
        </div>
      </section>}

      {/* ========================================================================= */}
      {/* TAB 4: WEIGHTS & CONCEPT SETTINGS (GROUPED BY SECTION)                    */}
      {/* ========================================================================= */}
      {activeTab==="settings"&&<section aria-label="Configuración de la plantilla" className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div><h2 className="text-sm font-black">Tu plantilla</h2><p className="text-xs text-muted-foreground">Abre un grupo para añadir o editar conceptos.</p></div>
          <button type="button" onClick={()=>handleOpenGroupModal()} className={primaryButton+" shrink-0"}>+ Grupo</button>
        </div>
        <button type="button" className={compactButton+" w-full justify-between"} onClick={()=>{setWeightDraft(Object.fromEntries(groups.map(g=>[g.id,g.weight??1])));setShowGroupWeights(true);}}>
          Pesos de grupos <span className="text-muted-foreground">Reparto de 100 pt ›</span>
        </button>
        {groups.map(group=>{
          const open=collapsedSettingsGroups[group.id]===false;
          const list=concepts.filter(c=>c.groupId===group.id);
          const limit=weights.find(w=>w.group.id===group.id);
          return <div key={group.id} className="overflow-hidden rounded-xl border border-border bg-card">
            <button type="button" aria-expanded={open} onClick={()=>toggleSettingsGroupCollapse(group.id)} className="min-h-12 w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-muted/60">
              <span className="min-w-0 flex-1 break-words text-sm font-bold">{group.name}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground">{pointsText(limit?.baseMax??0)} % · {list.length}</span>
              <span className="text-muted-foreground" aria-hidden="true">{open?"▴":"▾"}</span>
            </button>
            {open&&<div className="border-t border-border px-3 pb-2">
              {group.description&&<p className="pt-2 text-xs text-muted-foreground">{group.description}</p>}
              {!!limit?.innerTotal&&<p className="pt-2 text-xs font-semibold text-muted-foreground">{pointsText(limit.innerTotal)} de peso interno se reparten {pointsText(limit.baseMax)} puntos de la nota base.</p>}
              <ul className="divide-y divide-border/60">
                {list.map(c=><li key={c.id} className="flex items-center gap-2 py-1">
                  <button type="button" aria-label={`Editar ${c.name}`} onClick={()=>handleOpenConceptModal(c)} className="min-h-12 flex-1 min-w-0 text-left hover:text-primary">
                    <span className="block font-bold text-sm break-words">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">{scoreModeNames[c.scoreMode??"objective"]} · {c.optional?"Extra":`Peso ${c.weight}/${pointsText(limit?.innerTotal??0)}`}</span>
                  </button>
                  <span className="shrink-0 text-xs font-bold text-primary">{c.optional?"+":""}{pointsText(limit?.criteria.find(x=>x.concept.id===c.id)?.maxPoints??0)} pt máx. ›</span>
                </li>)}
              </ul>
              {!list.length&&<p className="py-2 text-xs text-muted-foreground">Este grupo aún no tiene conceptos.</p>}
              <div className="flex flex-wrap gap-2 pt-2">
                <button type="button" className={primaryButton} onClick={()=>handleOpenConceptModal(undefined,group.id)}>+ Concepto</button>
                <button type="button" className={compactButton} onClick={()=>handleOpenGroupModal(group)}>Editar grupo</button>
              </div>
            </div>}
          </div>;
        })}
      </section>}

      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* MODAL: EDIT / ADD OFFER WITH CAR COMMUTE CALCULATOR                       */}
      {/* ========================================================================= */}
      {showOfferModal&&<Editor title={editingOffer?"Editar oferta":"Nueva oferta"} onClose={()=>setShowOfferModal(false)} footer={<><button type="button" onClick={()=>setShowOfferModal(false)} className={compactButton+" flex-1 sm:flex-none"}>Cancelar</button>
          <button type="button" onClick={handleSaveOffer} className={primaryButton+" flex-1 sm:flex-none"}>Guardar oferta</button></>}>
            <Fold label="Datos básicos" name="offer-editor" defaultOpen>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-black text-foreground uppercase mb-1">
                  Título del Puesto *
                </label>
                <input
                  type="text"
                  aria-label="Título del puesto"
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
                  aria-label="Empresa"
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

            </div>
            </Fold>
            <Fold label="Jornada y modalidad" name="offer-editor" meta={offerWorkModality==="hibrido"?offerOfficeDays+" días en oficina":offerWorkModality==="remoto"?"Remoto":"Presencial"}>
            <div className="grid gap-3 sm:grid-cols-2 mb-3">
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

            </Fold>
            <Fold label="Desplazamiento en coche" name="offer-editor" meta={offerCommuteKm?offerCommuteKm+" km de ida":undefined}>
            {/* DEDICATED CAR COMMUTE CALCULATOR SECTION */}
            <div className="bg-muted/40 p-3 rounded-xl border border-border space-y-2">
              <div className="flex justify-between items-center">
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

            </Fold>
            <p className="text-xs font-black text-muted-foreground uppercase tracking-wide pt-1">Evaluación por grupos</p>
              {groups.map((group) => {
                const criteria = concepts.filter(c=>c.groupId===group.id);
                if (!criteria.length) return null;
                return <Fold key={group.id} label={group.name} name="offer-editor" meta={criteria.length}>

                  <div className="space-y-2 pt-2">{criteria.map(c=><div key={c.id} className="bg-card rounded-xl border border-border p-3 space-y-2">
                    <div><strong>{c.name}</strong>{c.optional&&<span className="ml-2 text-muted-foreground">Extra opcional</span>}</div>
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
                    <details>
                      <summary className="text-xs text-muted-foreground cursor-pointer">{offerConceptNotes[c.id]?"Ver comentario":"+ Comentario"}</summary>
                      <label className="block space-y-1"><span className="sr-only">Comentario</span>
                      <input className={inputStyle} value={offerConceptNotes[c.id]??""} onChange={e=>setOfferConceptNotes(old=>({...old,[c.id]:e.target.value}))}/>
                      </label>
                    </details>
                  </div>)}</div>
                </Fold>;
              })}
            <Fold label="Notas de la oferta" name="offer-editor">
                <textarea aria-label="Notas de la oferta" className={inputStyle} rows={3} value={offerNotes} onChange={e=>setOfferNotes(e.target.value)} />
              </Fold>
      </Editor>}

      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT GROUP                                                  */}
      {/* ========================================================================= */}
      {showGroupWeights&&<Editor title="Pesos de grupos" onClose={()=>setShowGroupWeights(false)} footer={<>
        <button type="button" className={compactButton+" flex-1 sm:flex-none"} onClick={()=>setShowGroupWeights(false)}>Cancelar</button>
        <button type="button" className={primaryButton+" flex-1 sm:flex-none"} onClick={()=>{saveData(offers,concepts,groups.map(g=>({...g,weight:weightDraft[g.id]??g.weight??1})));setShowGroupWeights(false);}}>Guardar pesos</button>
      </>}>
        <p className="text-xs text-muted-foreground">El porcentaje se calcula sobre la suma de pesos. Si suman 100, un peso de 20 equivale al 20 %. Los extras van aparte.</p>
        <div className="rounded-xl border border-border divide-y divide-border">
          {templateWeights(concepts,groups.map(g=>({...g,weight:weightDraft[g.id]??g.weight??1}))).map(({group,baseMax,innerTotal})=><div key={group.id} className="flex items-center gap-2 p-2.5">
            <label className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_4.1rem] items-center gap-2">
              <span className="break-words font-bold text-sm">{group.name}<span className="block text-xs font-normal text-muted-foreground">{innerTotal>0?"Peso relativo":"Sin conceptos de base"}</span></span>
              <input aria-label={`Peso de ${group.name}`} inputMode="decimal" type="number" step="any" min={0} max={100} className={inputStyle+" px-1 text-center"} value={weightDraft[group.id]??group.weight??1} onChange={e=>setWeightDraft(d=>({...d,[group.id]:Math.max(0,Math.min(100,Number(e.target.value)))}))}/>
            </label>
            <strong className="w-14 shrink-0 text-right text-xs text-primary">{pointsText(baseMax)} %</strong>
          </div>)}
        </div>
      </Editor>}

      {showGroupModal&&<Editor title={editingGroup?"Editar grupo":"Nuevo grupo"} onClose={()=>setShowGroupModal(false)} footer={<><button type="button" onClick={()=>setShowGroupModal(false)} className={compactButton+" flex-1 sm:flex-none"}>Cancelar</button>
          <button type="button" onClick={handleSaveGroup} className={primaryButton+" flex-1 sm:flex-none"}>Guardar grupo</button></>}>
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

            </div>
            <Fold label="Detalles del grupo" meta={`Peso ${groupWeight}`}>
              <div className="space-y-3">
                <label className="block space-y-1">Descripción (opcional)
                  <input value={groupDescription} className={inputStyle} onChange={e=>setGroupDescription(e.target.value)}/>
                </label>
                <label className="block space-y-1">Peso relativo del grupo (0–100)
                  <input className={inputStyle} type="number" min={0} max={100} value={groupWeight} onChange={e=>setGroupWeight(Number(e.target.value))}/>
                </label>
                <p className="text-xs text-muted-foreground">0 excluye el grupo de la nota base. El porcentaje real se reparte entre los grupos.</p>
              </div>
            </Fold>
            {editingGroup&&<details className="border-t border-border pt-2 text-xs">
              <summary className="cursor-pointer text-muted-foreground">Más opciones</summary>
              <button type="button" className="mt-2 min-h-10 font-bold text-rose-600 dark:text-rose-400" onClick={()=>{handleDeleteGroup(editingGroup.id);setShowGroupModal(false);}}>Eliminar grupo</button>
            </details>}
      </Editor>}

      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT CONCEPT                                                */}
      {/* ========================================================================= */}
      {showConceptModal&&<Editor title={editingConcept?"Editar concepto":"Nuevo concepto"} onClose={()=>setShowConceptModal(false)} footer={<><button type="button" onClick={()=>setShowConceptModal(false)} className={compactButton+" flex-1 sm:flex-none"}>Cancelar</button>
          <button type="button" onClick={handleSaveConcept} className={primaryButton+" flex-1 sm:flex-none"}>Guardar concepto</button></>}>
            <nav aria-label="Secciones del concepto" className="sticky -top-3 z-10 grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs">
              <button type="button" aria-pressed={conceptSection==="data"} onClick={()=>setConceptSection("data")} className={compactButton+" aria-pressed:bg-primary/10 aria-pressed:text-primary"}>Datos</button>
              <button type="button" aria-pressed={conceptSection==="points"} onClick={()=>setConceptSection("points")} className={compactButton+" aria-pressed:bg-primary/10 aria-pressed:text-primary"}>Puntuación</button>
            </nav>
            {conceptSection==="data"&&<section aria-label="Datos del concepto" className="space-y-3 rounded-xl border border-border bg-card p-3">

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

              <Fold label="Descripción (opcional)">
                <input aria-label="Descripción del concepto" className={inputStyle} value={conceptDescription} onChange={e=>setConceptDescription(e.target.value)} />
              </Fold>

              <ScoringFields section="data" concept={makeConcept()} update={patch=>setScoring(current=>({...current,...patch}))} />
            </section>}
            {conceptSection==="points"&&<section aria-label="Puntuación del concepto" className="space-y-3">
              <ScoringFields section="points" concept={makeConcept()} update={patch=>setScoring(current=>({...current,...patch}))} />
            </section>}
            {editingConcept&&conceptSection==="data"&&<details className="border-t border-border pt-2 text-xs">
              <summary className="cursor-pointer text-muted-foreground">Más opciones</summary>
              <button type="button" className="mt-2 min-h-10 font-bold text-rose-600 dark:text-rose-400" onClick={()=>{handleDeleteConcept(editingConcept.id);setShowConceptModal(false);}}>Eliminar concepto</button>
            </details>}
      </Editor>}
    </div>
  );
}
