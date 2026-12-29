import {annualizeGrossSalary,isMonetaryBonus} from "./bonusAmount.ts";
import {conceptScore,conceptScoreParts,evaluateJobOffers, type FuelSettings} from "./initialData.ts";
import {FIXED_GATE,evaluateDecisionGates,markedGateIds,type DecisionGates,type DecisionGateCheck} from "./decisionGates.ts";
import {readPendingEstimationPercent} from "./salaryEstimation.ts";
import type {ApplicationEvent, Concept, ConceptGroup, EvaluationResult, JobApplication, JobOffer, OfferStatus, SalaryRange} from "./types";

export const applicationStages: ReadonlyArray<{id:OfferStatus;label:string}> = [
  {id:"saved",label:"Por aplicar"},
  {id:"applied",label:"Aplicado · esperando"},
  {id:"contacted",label:"Contacto de selección"},
  {id:"hr_interview",label:"Entrevista RRHH"},
  {id:"technical_interview",label:"Entrevista técnica / responsable"},
  {id:"final_interview",label:"Entrevista final / dirección"},
  {id:"interviewing",label:"Entrevista (sin especificar)"},
  {id:"hr_offer",label:"Oferta RRHH"},
  {id:"received",label:"Oferta recibida"},
  {id:"negotiating",label:"En negociación"},
  {id:"accepted",label:"Aceptada"},
  {id:"rejected",label:"No seleccionado"},
  {id:"cancelled",label:"Proceso cancelado"},
  {id:"withdrawn",label:"Retirada por mí"},
  {id:"discarded",label:"Descartada"},
];
const closed=new Set<OfferStatus>(["accepted","rejected","cancelled","withdrawn","discarded"]);
export const isClosedStatus=(status:OfferStatus)=>closed.has(status);
export const closureReasons=[{id:"withdrawn",label:"Me retiro yo"},{id:"rejected",label:"No me seleccionan"},{id:"cancelled",label:"Cancelan la vacante"}] as const;
export function orderedApplicationEvents(history:ApplicationEvent[]|undefined) {
  return (history??[]).map((event,index)=>({event,index})).sort((a,b)=>b.event.date.localeCompare(a.event.date)||b.index-a.index);
}
export const latestApplicationEvent=(offer:JobOffer)=>orderedApplicationEvents(offer.application?.history)[0]?.event;
export const currentApplicationStatus=(offer:JobOffer):OfferStatus=>offer.isCurrent?"current":latestApplicationEvent(offer)?.status??(validApplicationStatus(offer.status)&&offer.status!=="current"?offer.status:"saved");
export const isClosedApplication=(offer:JobOffer)=>!offer.isCurrent&&closed.has(currentApplicationStatus(offer));
export function allApplicationEvents(offers:JobOffer[]){
  return offers.filter(offer=>!offer.isCurrent).flatMap(offer=>orderedApplicationEvents(offer.application?.history).map(row=>({...row,offer})))
    .sort((a,b)=>b.event.date.localeCompare(a.event.date)||b.index-a.index||a.offer.id.localeCompare(b.offer.id));
}
export const applicationStageLabel=(status:OfferStatus)=>status==="current"?"Puesto actual":applicationStages.find(s=>s.id===status)?.label??"Sin estado";
export function validApplicationStatus(value:unknown):value is OfferStatus{
  return value==="current"||applicationStages.some(s=>s.id===value);
}
export const localDate=()=>new Date().toLocaleDateString("sv-SE");
export const validDate=(value:unknown):value is string=>{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+"T00:00:00Z");
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
};
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const optional=(value:unknown,test:(v:unknown)=>boolean)=>value===undefined||test(value);
const shortText=(value:unknown,max:number)=>typeof value==="string"&&value.length<=max;
export const MAX_SALARY=1_000_000;
const salaryNumber=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=MAX_SALARY;
export function validSalaryRange(value:unknown):value is SalaryRange{
  if(!object(value)||!optional(value.min,salaryNumber)||!optional(value.max,salaryNumber))return false;
  return (value.min!==undefined||value.max!==undefined)&&(value.min===undefined||value.max===undefined||Number(value.min)<=Number(value.max));
}
export function validSourceUrl(value:unknown):value is string{
  if(typeof value!=="string"||value.length>2000)return false;
  try {const url=new URL(value);return ["https:","http:"].includes(url.protocol)&&!url.username&&!url.password;}catch{return false;}
}
export function validApplication(value:unknown):value is JobApplication{
  if(!object(value))return false;
  return optional(value.sourceUrl,validSourceUrl)&&optional(value.description,v=>shortText(v,20000))&&
    optional(value.advertisedSalary,validSalaryRange)&&optional(value.targetSalary,validSalaryRange)&&
    optional(value.history,v=>Array.isArray(v)&&v.length<=250&&v.every(event=>object(event)&&validApplicationStatus(event.status)&&
      event.status!=="current"&&validDate(event.date)&&optional(event.note,n=>shortText(n,2000))));
}
const money=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0});
export const formatSalary=(n:number)=>money.format(n);
export function formatSalaryRange(range?:SalaryRange){
  if(!range)return "Sin informar";
  if(range.min!==undefined&&range.max!==undefined)return range.min===range.max?formatSalary(range.min):`${formatSalary(range.min)} – ${formatSalary(range.max)}`;
  return range.min!==undefined?`Desde ${formatSalary(range.min)}`:range.max!==undefined?`Hasta ${formatSalary(range.max)}`:"Sin informar";
}
const round=(n:number)=>Math.round(n*100)/100;
const criteria=(result:EvaluationResult)=>result.groupResults.flatMap(g=>g.criteria).filter(c=>c.maxPoints>0);

/** Unknown criteria stay unknown: the range is the mathematical floor and ceiling, not a prediction. */
export function scoreBounds(result:EvaluationResult,scope:"all"|"base"|"extras"="all"){
  let low=0,pendingWeight=0,total=0;
  for(const item of criteria(result)){
    if(scope==="base"&&item.isExtra||scope==="extras"&&!item.isExtra)continue;
    total+=item.maxPoints;
    if(item.score10===null){
      pendingWeight+=item.pendingWeight??item.maxPoints;
      low+=item.knownPoints??0;
    }else low+=item.points??0;
  }
  return {low:round(low),high:round(low+pendingWeight),total:round(total),
    coverage:total?Math.min(pendingWeight>1e-9?99:100,Math.round((total-pendingWeight)/total*100)):0};
}
function salaryConcept(concepts:Concept[]){
  const c=concepts.find(c=>c.id===FIXED_GATE);
  return c&&c.scoreMode!=="personal"&&(!c.objectiveSource||c.objectiveSource==="value")&&
    (c.unit==="EUR_YEAR"||c.unit==="EUR_MONTH")?c:undefined;
}
export function withScenarioSalary(offer:JobOffer,concepts:Concept[],annual:number):JobOffer|null{
  const c=salaryConcept(concepts);
  return c?{...offer,fixedSalaryRange:undefined,values:{...offer.values,[c.id]:c.unit==="EUR_MONTH"?annual/12:annual}}:null;
}
export type SalaryModel={concepts:Concept[];groups:ConceptGroup[];fuel:FuelSettings;mealSaving:number;pendingEstimationPercent?:number};
export function salaryScenario(offer:JobOffer,annual:number,model:SalaryModel){
  const scenario=withScenarioSalary(offer,model.concepts,annual);
  return scenario?scoreBounds(evaluateJobOffers([scenario],model.concepts,model.groups,model.fuel,model.mealSaving)[0]):null;
}
export const SALARY_STEP=1000;
export const SALARY_TARGET_GAIN=5;
const REFERENCE_UNKNOWN_FRACTION=0.5;
export type SalaryBand={min:number;max:number;minDelta:number;peakSalary:number;peakDelta:number};
export type SalaryDecisionBand=SalaryBand&{targetSalary:number;targetDelta:number;pendingGates:DecisionGateCheck[]};
export type InterviewBasis="complete"|"estimated";
export type InterviewBand=SalaryDecisionBand&{failedGates:DecisionGateCheck[];anchored?:boolean;minScore:number;targetScore:number};
export type InterviewEstimate={basis:InterviewBasis;pendingEstimationPercent:number;referenceScore:number|null;referenceComplete:boolean;offerHasPending:boolean;bands:InterviewBand[];bestSalary:number|null;bestDelta:number|null;bestPossibleDelta:number|null};
export type SalaryDecision={
  kind:"missing"|"target"|"not_worth"|"uncertain"|"blocked";
  bands:SalaryDecisionBand[];
  bestSalary:number|null;bestDelta:number|null;bestPossibleDelta:number|null;
  conditionCount:number;
  blockers:DecisionGateCheck[];
};
export type SalaryCriterionComparison={conceptId:string;maxPoints:number;currentPoints:number;offerPoints:number;currentPending?:boolean;offerPending?:boolean;offerKnownPoints?:number};
export type SalaryPointComparison={
  salary:number;currentPoints:number;offerPoints:number;delta:number;maxPoints:number;criteria:SalaryCriterionComparison[];
  currentTotal:ReturnType<typeof scoreBounds>;offerTotal:ReturnType<typeof scoreBounds>;
  deltaMin:number;deltaMax:number;salaryDelta:number;otherDelta:number;currentGlobal:number|null;offerGlobal:number|null;
};
/** Compare the same weighted criteria in both jobs, without imputing unknowns.
 * A salary simulation changes only fixed pay and dependent percentage bonus.
 * Search the entire positive salary grid; retain the theoretical bands and separately
 * derive decision bands subject to the explicitly configured hard requirements.
 * No monotonicity assumption: custom curves may produce several separate bands.
 */
export function salaryImprovement(offer:JobOffer,reference:JobOffer|undefined,model:SalaryModel,gates:DecisionGates={}){
  if(!reference||reference.id===offer.id||offer.isCurrent)return null;
  const {concepts,groups,fuel,mealSaving}=model;
  const pendingEstimationPercent=readPendingEstimationPercent(model.pendingEstimationPercent);
  const currentSalary=annualizeGrossSalary(reference.values,concepts);
  if(currentSalary===null||!salaryConcept(concepts))return null;
  const ref=evaluateJobOffers([reference],concepts,groups,fuel,mealSaving)[0];
  const base=withScenarioSalary(offer,concepts,currentSalary)!;
  const first=evaluateJobOffers([base],concepts,groups,fuel,mealSaving)[0];
  const referenceKnown=new Map(criteria(ref).filter(c=>c.score10!==null).map(c=>[c.conceptId,c]));
  const comparable=criteria(first).filter(c=>c.score10!==null&&referenceKnown.has(c.conceptId));
  const weight=criteria(first).reduce((n,c)=>n+c.maxPoints,0);
  const comparableMax=comparable.reduce((n,c)=>n+c.maxPoints,0);
  const complete=comparable.length===criteria(first).length;
  const coverage=weight?Math.min(complete?100:99,Math.round(comparableMax/weight*100)):0;
  const refPoints=comparable.reduce((n,c)=>n+(referenceKnown.get(c.conceptId)?.points??0),0);
  const limit=MAX_SALARY;
  const bands:SalaryBand[]=[];
  const insufficient=!comparable.some(c=>c.conceptId===FIXED_GATE);
  const conditionCount=comparable.filter(c=>c.conceptId!==FIXED_GATE).length;
  const decision:SalaryDecision={kind:"missing",bands:[],bestSalary:null,bestDelta:null,bestPossibleDelta:null,conditionCount,blockers:[]};
  const interview:InterviewEstimate={basis:"estimated",pendingEstimationPercent,referenceScore:null,referenceComplete:false,offerHasPending:false,bands:[],bestSalary:null,bestDelta:null,bestPossibleDelta:null};
  if(insufficient)return {interview,bands,coverage,currentSalary,currentDelta:null,fixedDelta:null,limit,insufficient,comparableCount:comparable.length,comparisonAt:undefined,interviewComparisonAt:undefined,decision};
  // Only these criteria depend on the hypothetical salary. Reuse other contributions.
  const dependent=comparable.flatMap(c=>{
    const concept=concepts.find(x=>x.id===c.conceptId);
    return concept&&(c.conceptId===FIXED_GATE||offer.annualBonusPercent!=null&&isMonetaryBonus(concept))?[{concept,maxPoints:c.maxPoints,isExtra:c.isExtra}]:[];
  });
  const dependentById=new Map(dependent.map(c=>[c.concept.id,c]));
  const dependentIds=new Set(dependentById.keys());
  const constantCriteria=comparable.filter(c=>!dependentIds.has(c.conceptId));
  const constant=constantCriteria.reduce((n,c)=>n+(c.points??0),0);
  const constantExtra=constantCriteria.filter(c=>c.isExtra).reduce((n,c)=>n+(c.points??0),0);
  const displayRound=(n:number)=>Math.round((n+Number.EPSILON)*10)/10||0;
  const deltaAt=(salary:number,rawComparable=false)=>{
    const scenario=withScenarioSalary(offer,concepts,salary)!;
    let points=constant,extra=constantExtra;
    for(const {concept,maxPoints,isExtra} of dependent){
      const score=conceptScore(concept,scenario,fuel,concepts,mealSaving);
      if(score===null)return null;
      points+=score/10*maxPoints;
      if(isExtra)extra+=score/10*maxPoints;
    }
    // A genuinely visible improvement, at the same precision as the score UI.
    if(complete&&ref.finalScore!==null)return displayRound(displayRound(points-extra)+displayRound(extra)-ref.finalScore);
    return rawComparable?points-refPoints:Math.round((points-refPoints)*10+1e-8)/10||0;
  };
  // Unknown contributions are bounded, never treated as actual zero or invented values.
  const currentTotal=scoreBounds(ref);
  const allDependent=criteria(first).flatMap(item=>{
    const concept=concepts.find(c=>c.id===item.conceptId);
    return concept&&(concept.id===FIXED_GATE||offer.annualBonusPercent!=null&&isMonetaryBonus(concept))?[{concept,maxPoints:item.maxPoints}]:[];
  });
  const allDependentIds=new Set(allDependent.map(d=>d.concept.id));
  const otherCriteria=criteria(first).filter(c=>!allDependentIds.has(c.conceptId));
  const otherUpper=otherCriteria.reduce((sum,c)=>sum+(c.score10===null?(c.knownPoints??0)+(c.pendingWeight??c.maxPoints):c.points??0),0);
  const upperDeltaAt=(salary:number)=>{
    const scenario=withScenarioSalary(offer,concepts,salary)!;
    const high=allDependent.reduce((sum,{concept,maxPoints})=>{
      return sum+conceptScoreParts(concept,scenario,fuel,concepts,mealSaving).reduce((n,p)=>n+(p.score??10)/10*p.weight*maxPoints,0);
    },otherUpper);
    return round(high-currentTotal.low);
  };
  const comparisonAt=(salary:number):SalaryPointComparison|null=>{
    if(!Number.isFinite(salary)||salary<0)return null;
    const scenario=withScenarioSalary(offer,concepts,salary)!;
    const rows:SalaryCriterionComparison[]=[];
    for(const item of comparable){
      const dep=dependentById.get(item.conceptId);
      const score=dep?conceptScore(dep.concept,scenario,fuel,concepts,mealSaving):item.score10;
      if(score===null)return null;
      rows.push({conceptId:item.conceptId,maxPoints:item.maxPoints,currentPoints:referenceKnown.get(item.conceptId)?.points??0,
        offerPoints:dep?score/10*dep.maxPoints:item.points??0});
    }
    const offerPoints=rows.reduce((sum,row)=>sum+row.offerPoints,0);
    const delta=deltaAt(salary);
    const simulated=evaluateJobOffers([scenario],concepts,groups,fuel,mealSaving)[0];
    const offerTotal=scoreBounds(simulated);
    const fixedRow=rows.find(row=>row.conceptId===FIXED_GATE);
    const salaryDelta=round((fixedRow?.offerPoints??0)-(fixedRow?.currentPoints??0));
    return delta===null?null:{salary,currentPoints:refPoints,offerPoints,delta,maxPoints:comparableMax,criteria:rows,
      currentTotal,offerTotal,currentGlobal:ref.finalScore,offerGlobal:simulated.finalScore,deltaMin:round(offerTotal.low-currentTotal.high),deltaMax:round(offerTotal.high-currentTotal.low),
      salaryDelta,otherDelta:round(offerPoints-refPoints-((fixedRow?.offerPoints??0)-(fixedRow?.currentPoints??0)))};
  };
  // The interview recommendation uses the entire weighted score, with a
  // prudent estimate only for pending criteria. Use a single policy regardless
  // of whether the mathematical worst case can reach parity. Keep the actual
  // evaluation and the theoretical low/high bounds separate from projections.
  const globalCriteria=criteria(first);
  const globalDependent=new Map(allDependent.map(row=>[row.concept.id,row]));
  const globalRows=globalCriteria.map(item=>{
    const concept=concepts.find(c=>c.id===item.conceptId)!;
    const offerParts=conceptScoreParts(concept,base,fuel,concepts,mealSaving);
    const refParts=conceptScoreParts(concept,reference,fuel,concepts,mealSaving);
    // For a missing reference share, use corresponding offer evidence, or
    // the neutral midpoint (zero for extras). Never estimate a known share.
    const parts=offerParts.map((offerPart,i)=>{
      const currentScore=refParts[i].score;
      const projectedCurrent=currentScore??offerPart.score??(item.isExtra?0:10*REFERENCE_UNKNOWN_FRACTION);
      return {maxPoints:offerPart.weight*item.maxPoints,currentScore,projectedCurrent,
        projectedOfferPoints:projectedCurrent/10*offerPart.weight*item.maxPoints*pendingEstimationPercent/100,offerScore:offerPart.score};
    });
    const currentPending=parts.some(p=>p.currentScore===null);
    const refLow=parts.reduce((n,p)=>n+(p.currentScore??0)/10*p.maxPoints,0);
    const refHigh=parts.reduce((n,p)=>n+(p.currentScore??10)/10*p.maxPoints,0);
    const projectedCurrent=parts.reduce((n,p)=>n+p.projectedCurrent/10*p.maxPoints,0);
    return {item,parts,currentPending,refLow,refHigh,projectedCurrent};
  });
  const globalTotal=(value:(row:typeof globalRows[number])=>number)=>{
    let basePoints=0,extraPoints=0;
    for(const row of globalRows){
      if(row.item.isExtra)extraPoints+=value(row);else basePoints+=value(row);
    }
    return displayRound(displayRound(basePoints)+displayRound(extraPoints));
  };
  const refLow=globalTotal(row=>row.refLow);
  const refHigh=globalTotal(row=>row.refHigh);
  const refProjected=globalTotal(row=>row.projectedCurrent);
  const referenceComplete=globalRows.every(row=>!row.currentPending);
  interview.referenceComplete=referenceComplete;
  interview.offerHasPending=globalRows.some(row=>row.parts.some(p=>p.offerScore===null));
  const globalAt=(salary:number)=>{
    const scenario=withScenarioSalary(offer,concepts,salary)!;
    const rows=globalRows.map(row=>{
      const dep=globalDependent.get(row.item.conceptId);
      const scores=dep?conceptScoreParts(dep.concept,scenario,fuel,concepts,mealSaving):null;
      let offerPoints=0,knownPoints=0,high=0,offerPending=false,hasKnown=false;
      for(const [i,part] of row.parts.entries()){
        const score=scores?scores[i].score:part.offerScore;
        if(score===null){offerPending=true;offerPoints+=part.projectedOfferPoints;high+=part.maxPoints;}
        else {hasKnown=true;const points=score/10*part.maxPoints;knownPoints+=points;high+=points;offerPoints+=points;}
      }
      return {...row,offerPoints,knownPoints,high,offerPending,hasKnown};
    });
    let lowBase=0,lowExtra=0,highBase=0,highExtra=0,projectedBase=0,projectedExtra=0;
    for(const row of rows){
      if(row.item.isExtra){lowExtra+=row.knownPoints;highExtra+=row.high;projectedExtra+=row.offerPoints;}
      else {lowBase+=row.knownPoints;highBase+=row.high;projectedBase+=row.offerPoints;}
    }
    const total=(base:number,extra:number)=>displayRound(displayRound(base)+displayRound(extra));
    return {scenario,rows,low:total(lowBase,lowExtra),high:total(highBase,highExtra),projected:total(projectedBase,projectedExtra)};
  };
  type Search={bands:InterviewBand[];active?:InterviewBand;bestSalary:number|null;bestDelta:number|null};
  const estimated:Search={bands:[],bestSalary:null,bestDelta:null};
  const addInterview=(search:Search,salary:number,score:number,referenceScore:number,checks:DecisionGateCheck[])=>{
    const delta=displayRound(score-referenceScore);
    if(search.bestDelta===null||delta>search.bestDelta){search.bestSalary=salary;search.bestDelta=delta;}
    if(delta<0){search.active=undefined;return;}
    if(!search.active){
      search.active={min:salary,max:salary,minDelta:delta,peakSalary:salary,peakDelta:delta,targetSalary:salary,targetDelta:delta,minScore:score,targetScore:score,
        pendingGates:checks.filter(c=>c.state==="pending"),failedGates:checks.filter(c=>c.state==="fails")};
      search.bands.push(search.active);
    }
    const band=search.active;
    band.max=salary;
    if(delta>band.peakDelta){band.peakSalary=salary;band.peakDelta=delta;}
    if(band.targetDelta<SALARY_TARGET_GAIN&&delta>band.targetDelta){band.targetSalary=salary;band.targetDelta=delta;band.targetScore=score;}
  };
  let active:SalaryBand|undefined,eligible:SalaryDecisionBand|undefined;
  const hasGates=markedGateIds(gates).length>0;
  let fewestFailures=Infinity;
  for(let salary=SALARY_STEP;salary<=limit;salary+=SALARY_STEP){
    const delta=deltaAt(salary);
    if(delta!==null&&delta>0){
      if(!active){active={min:salary,max:salary,minDelta:delta,peakSalary:salary,peakDelta:delta};bands.push(active);}
      active.max=salary;
      if(delta>active.peakDelta){active.peakSalary=salary;active.peakDelta=delta;}
    }else active=undefined;
    const global=globalAt(salary);
    const checks=hasGates?evaluateDecisionGates(global.scenario,concepts,gates,fuel,mealSaving).checks:[];
    const failures=checks.filter(check=>check.state==="fails");
    addInterview(estimated,salary,global.projected,refProjected,checks);
    const bestPossible=displayRound(global.high-refLow);
    if(interview.bestPossibleDelta===null||bestPossible>interview.bestPossibleDelta)interview.bestPossibleDelta=bestPossible;
    if(delta===null){eligible=undefined;continue;}
    if(failures.length<fewestFailures){fewestFailures=failures.length;decision.blockers=failures;}
    if(failures.length){eligible=undefined;continue;}
    const possible=complete?delta:upperDeltaAt(salary);
    if(decision.bestPossibleDelta===null||possible>decision.bestPossibleDelta)decision.bestPossibleDelta=possible;
    if(decision.bestDelta===null||delta>decision.bestDelta){decision.bestDelta=delta;decision.bestSalary=salary;}
    if(delta<=0){eligible=undefined;continue;}
    if(!eligible){
      eligible={min:salary,max:salary,minDelta:delta,peakSalary:salary,peakDelta:delta,targetSalary:salary,targetDelta:delta,pendingGates:checks.filter(c=>c.state==="pending")};
      decision.bands.push(eligible);
    }
    eligible.max=salary;
    if(delta>eligible.peakDelta){eligible.peakDelta=delta;eligible.peakSalary=salary;}
    // First point giving a noticeable +5 pt gain; otherwise the best attainable score.
    if(eligible.targetDelta<SALARY_TARGET_GAIN&&delta>eligible.targetDelta){
      eligible.targetSalary=salary;eligible.targetDelta=delta;
    }
  }
  decision.kind=decision.bestDelta===null?"blocked":
    decision.bestPossibleDelta!==null&&decision.bestPossibleDelta<0.05?"not_worth":
    conditionCount===0?"missing":decision.bands.length?"target":"uncertain";
  // The recommendation is provisional whenever weighted evidence is missing.
  // Hard requirements remain warnings, not hidden salary filters.
  interview.basis=complete?"complete":"estimated";
  interview.referenceScore=refProjected;
  interview.bands=estimated.bands;interview.bestSalary=estimated.bestSalary;interview.bestDelta=estimated.bestDelta;
  const referenceScore=interview.referenceScore;
  // Avoid recommending the artificial search boundary when even a nominal
  // salary qualifies: the actual fixed salary is a useful negotiation anchor.
  for(const band of interview.bands){
    if(band.min===SALARY_STEP&&currentSalary>=band.min&&currentSalary<=band.max){
      const global=globalAt(currentSalary),score=global.projected;
      const delta=displayRound(score-referenceScore);
      if(delta>=0){
        band.min=currentSalary;band.minScore=score;band.minDelta=delta;band.anchored=true;
        if(band.targetSalary<currentSalary){band.targetSalary=currentSalary;band.targetScore=score;band.targetDelta=delta;}
        const checks=hasGates?evaluateDecisionGates(global.scenario,concepts,gates,fuel,mealSaving).checks:[];
        band.pendingGates=checks.filter(c=>c.state==="pending");band.failedGates=checks.filter(c=>c.state==="fails");
      }
    }
  }
  const interviewComparisonAt=(salary:number):SalaryPointComparison|null=>{
    if(!Number.isFinite(salary)||salary<0)return null;
    const global=globalAt(salary);
    const rows:SalaryCriterionComparison[]=global.rows.map(row=>({conceptId:row.item.conceptId,maxPoints:row.item.maxPoints,
      currentPoints:row.projectedCurrent,offerPoints:row.offerPoints,currentPending:row.currentPending,offerPending:row.offerPending,
      ...(row.offerPending&&row.hasKnown?{offerKnownPoints:row.knownPoints}:{})}));
    const offerPoints=rows.reduce((sum,row)=>sum+row.offerPoints,0),currentPoints=rows.reduce((sum,row)=>sum+row.currentPoints,0);
    const offerGlobal=global.projected;
    const delta=displayRound(offerGlobal-referenceScore);
    const fixedRow=rows.find(row=>row.conceptId===FIXED_GATE);
    const salaryDelta=round((fixedRow?.offerPoints??0)-(fixedRow?.currentPoints??0));
    const offerTotal=scoreBounds(evaluateJobOffers([global.scenario],concepts,groups,fuel,mealSaving)[0]);
    return {salary,currentPoints,offerPoints,delta,maxPoints:weight,criteria:rows,currentTotal,offerTotal,
      currentGlobal:referenceScore,offerGlobal,deltaMin:displayRound(global.low-refHigh),deltaMax:displayRound(global.high-refLow),
      salaryDelta,otherDelta:round(offerPoints-currentPoints-salaryDelta)};
  };
  const fixed=annualizeGrossSalary(offer.values,concepts);
  return {interview,bands,coverage,currentSalary,currentDelta:deltaAt(currentSalary),fixedDelta:fixed===null?null:deltaAt(fixed),limit,insufficient:false,comparableCount:comparable.length,comparisonAt,interviewComparisonAt,decision};
}

export type ActivityDraft={index?:number;status:OfferStatus|"";date:string;note:string;closing?:boolean};
export type OpportunityDraft={
  fallbackStatus:OfferStatus;history:ApplicationEvent[];entry?:ActivityDraft;
};
export function opportunityDraft(offer?:JobOffer):OpportunityDraft{
  const a=offer?.application;
  return {fallbackStatus:a?.history?.length?"saved":offer?currentApplicationStatus(offer)==="current"?"saved":currentApplicationStatus(offer):"saved",
    history:[...(a?.history??[])]};
}
export function activityDraft(event?:ApplicationEvent,index?:number):ActivityDraft{
  return event?{index,status:event.status,date:event.date,note:event.note??""}:{status:"",date:localDate(),note:""};
}
export const closingActivityDraft=():ActivityDraft=>({...activityDraft(),closing:true});
export function saveActivityDraft(draft:OpportunityDraft):{draft:OpportunityDraft;error?:never}|{error:string;draft?:never}{
  const entry=draft.entry;
  if(!entry)return {draft};
  if(!entry.status||entry.status==="current"||!validApplicationStatus(entry.status))return {error:"Selecciona el tipo de actividad o cancela la edición."};
  if(!validDate(entry.date))return {error:"Revisa la fecha de la actividad."};
  if(entry.closing){
    if(!closureReasons.some(reason=>reason.id===entry.status))return {error:"Selecciona el motivo del cierre."};
    const latest=orderedApplicationEvents(draft.history)[0]?.event;
    if(latest&&entry.date<latest.date)return {error:"La fecha de cierre no puede ser anterior a la última actividad."};
  }
  const note=entry.note.trim();
  if(note.length>2000)return {error:"La nota no puede superar los 2.000 caracteres."};
  const event:ApplicationEvent={status:entry.status,date:entry.date,...(note?{note}:{})};
  const history=[...draft.history];
  if(entry.index!==undefined){
    if(!history[entry.index])return {error:"La actividad que estabas editando ya no existe."};
    history[entry.index]=event;
  }else{
    if(history.length>=250)return {error:"Has alcanzado el límite de 250 actividades."};
    history.push(event);
  }
  return {draft:{...draft,history,entry:undefined}};
}
export const draftStatus=(draft:OpportunityDraft):OfferStatus=>orderedApplicationEvents(draft.history)[0]?.event.status??draft.fallbackStatus;
export function applicationFromDraft(draft:OpportunityDraft,existing?:JobOffer):
  {application:JobApplication;status:OfferStatus;error?:never}|{error:string;application?:never;status?:never}{
  const saved=saveActivityDraft(draft);
  if(saved.error!==undefined)return {error:saved.error};
  const history=saved.draft.history;
  const previous=existing?.application;
  // Existing hidden text is preserved, rather than silently deleting previously saved data.
  const application:JobApplication={...(previous?.sourceUrl?{sourceUrl:previous.sourceUrl}:{}),...(previous?.description?{description:previous.description}:{}),
    ...(previous?.advertisedSalary?{advertisedSalary:previous.advertisedSalary}:{}),...(previous?.targetSalary?{targetSalary:previous.targetSalary}:{}),...(history.length?{history}:{})};
  return validApplication(application)?{application,status:draftStatus(saved.draft)}:{error:"Revisa los datos de candidatura (máximo 250 actividades y 2.000 caracteres por actividad)."};
}

export const PREVIEW_CANDIDATE_ID="preview-job-opportunity-example";
export const PREVIEW_REFERENCE_ID="preview-job-current-example";
export function previewOpportunity(offer:JobOffer):JobOffer{
  const {fixedSalaryRange: _range,...candidate}=offer;
  void _range;
  return {...candidate,id:PREVIEW_CANDIDATE_ID,title:"Senior Product Owner · ejemplo",company:"Empresa ficticia · Digital",status:"hr_interview",
    application:{history:[
      {status:"applied",date:"2026-12-02",note:"Candidatura enviada."},
      {status:"technical_interview",date:"2026-12-09",note:"Entrevista con el responsable del producto."},
      {status:"hr_interview",date:"2026-12-12",note:"Contacto RRHH: pendiente de confirmar condiciones y siguiente reunión."}
    ]},values:Object.fromEntries(Object.entries(offer.values).filter(([id])=>id!=="c_salary_base")),personalScores:Object.fromEntries(Object.entries(offer.personalScores??{}).filter(([id])=>id!=="c_role_stability"))};
}


/** Test examples are additive, never replace or promote an existing reference.
 * Demo amounts are stored in the workspace criterion's configured salary units.
 */
export function withPreviewExamples(offers:JobOffer[],reference:JobOffer,candidate:JobOffer,concepts:Concept[],includeCandidate=true){
  const next=[...offers];
  if(!next.some(o=>o.isCurrent)){
    let id=PREVIEW_REFERENCE_ID;
    for(let suffix=2;next.some(o=>o.id===id);suffix++)id=PREVIEW_REFERENCE_ID+"-"+suffix;
    const values={...reference.values};
    if(concepts.find(c=>c.id===FIXED_GATE)?.unit==="EUR_MONTH")values[FIXED_GATE]=60000/12;
    if(concepts.find(c=>c.id==="c_bonus_annual")?.unit==="EUR_MONTH")values.c_bonus_annual=2400/12;
    next.push({...reference,id,title:"Product Owner actual · ejemplo",company:"Empresa ficticia · Actual",isCurrent:true,status:"current",values});
  }
  if(includeCandidate&&!next.some(o=>o.id===PREVIEW_CANDIDATE_ID))next.push(previewOpportunity(candidate));
  return next;
}
