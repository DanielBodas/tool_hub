import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
import type { Workspace as ToolScope } from "@/lib/access-policy";
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { loadAllToolEnvs } from "@/lib/env";
import { DEFAULT_CONCEPTS, isFuelSettings, normalizeOfferConcept, readFuelSettings, type FuelSettings } from "@/modules/job-offer-evaluator/initialData";
import { isScoreFunction, validScorePoints } from "@/modules/job-offer-evaluator/scoreCurves";
import { createDecisionPreset, copyOffersForDecisionPreset, createDecisionDemoOffers } from "@/modules/job-offer-evaluator/decisionPreset";
import { applyMarketCurve, MARKET_ANCHORS, refreshMarketDefault } from "@/modules/job-offer-evaluator/marketBenchmark";
import { initializeConceptGates, isDecisionGates, readDecisionGates, type DecisionGates } from "@/modules/job-offer-evaluator/decisionGates";
import {compensationLabel,isMealSaving,mealLabel,readMealSaving,validateBenefitValues} from "@/modules/job-offer-evaluator/offerBenefits";
import {upgradeDevelopmentDefaults} from "@/modules/job-offer-evaluator/developmentRubric";
import {addTeamClimateDefault,renameClimateDefault} from "@/modules/job-offer-evaluator/teamClimate";
import {isWorkHoursPerDay} from "@/modules/job-offer-evaluator/workCalendar";
import {activeFixedSalaryRange,isFixedSalaryRange} from "@/modules/job-offer-evaluator/fixedSalaryRange";
import {annualizeGrossSalary,isFixedSalaryConcept} from "@/modules/job-offer-evaluator/bonusAmount";
import {isPendingEstimationPercent,readPendingEstimationPercent} from "@/modules/job-offer-evaluator/salaryEstimation";
import {validApplication,validApplicationStatus,previewOpportunity} from "@/modules/job-offer-evaluator/opportunity";
import type { Concept, ConceptGroup, JobOffer } from "@/modules/job-offer-evaluator/types";

loadAllToolEnvs();
const TOOL = "job-offer-evaluator";
// Isolate the new scoring model from the original workspace, even if preview and production share MongoDB.
const ID = "decision-workspace";
const LEGACY_ID = "comparison-workspace";
type Workspace = {offers:JobOffer[]; concepts:Concept[]; groups:ConceptGroup[];fuel:FuelSettings;mealSaving?:number;pendingEstimationPercent?:number;gates:DecisionGates};
type Snapshot = Workspace & {_id:string; revision:string;teamClimateIntroduced?:true};

async function database(access:ToolScope){
  if(process.env.VERCEL && !(process.env.VERCEL_ENV === "preview" ? process.env.TOOLHUB_PREVIEW_MONGODB_URI : process.env.MONGODB_URI)) throw Error("Missing database configuration");
  return toolDatabase(access, process.env.JOB_OFFER_EVALUATOR_DB_NAME || TOOL);
}
function collection(db:Awaited<ReturnType<typeof database>>) {
  return db.collection("workspace_v2");
}
function reply(body:object, status=200) {return NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});}
function validItems(value:unknown,limit:number):value is Record<string,unknown>[] {
  if(!Array.isArray(value)||value.length>limit)return false;
  const ids=new Set();
  return value.every(item=>{
    if(!item||typeof item!=="object"||typeof item.id!=="string"||!item.id||item.id.length>120||ids.has(item.id))return false;
    ids.add(item.id);return true;
  });
}
function object(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==="object"&&!Array.isArray(v);}
const number=(v:unknown,min=-Infinity,max=Infinity)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
const optional=(v:unknown,valid:(v:unknown)=>boolean)=>v===undefined||valid(v);
const text=(v:unknown)=>typeof v==="string";
function records(v:unknown,valid:(v:unknown)=>boolean){
  return object(v)&&Object.values(v).every(valid);
}
function validWorkspace(data:Record<string,unknown>){
  if(!validItems(data.groups,150)||!validItems(data.concepts,500)||!validItems(data.offers,500))return false;
  const groups=new Set(data.groups.map(g=>g.id));
  return data.groups.every(g=>text(g.name)&&text(g.color)&&optional(g.weight,v=>number(v,0)))&&
    data.concepts.every(c=>groups.has(c.groupId)&&text(c.name)&&number(c.weight,0)&&
      optional(c.scoreFunction,isScoreFunction)&&
      ((c.scoreFunction==="curve"||c.scoreFunction==="steps")
        ? validScorePoints(c.scorePoints,...(c.id==="c_telework"?[0,5] as const:[] as const))
        : optional(c.scorePoints,validScorePoints))&&
      optional(c.scoreZero,number)&&optional(c.scoreTen,number)&&optional(c.bonusPoints,v=>number(v,0,20))&&
      optional(c.personalWeight,v=>number(v,0,100))&&optional(c.monetaryEquivalencePerUnit,number))&&
    data.offers.every(o=>text(o.title)&&text(o.company)&&optional(o.status,validApplicationStatus)&&optional(o.application,validApplication)&&records(o.values,v=>typeof v==="boolean"||number(v))&&validateBenefitValues(o.values as JobOffer["values"])&&
      optional(o.fixedSalaryRange,value=>isFixedSalaryRange(value)&&
        (!((data.concepts as unknown as Concept[]).some(isFixedSalaryConcept))||!!activeFixedSalaryRange(o as unknown as JobOffer,data.concepts as unknown as Concept[])))&&
      optional(o.annualBonusPercent,v=>v===null||number(v,0))&&
      optional(o.personalScores,v=>records(v,n=>number(n,0,10)))&&optional(o.conceptNotes,v=>records(v,text))&&
      optional(o.commuteKmOneWay,v=>number(v,0))&&optional(o.commuteMinutesRoundTrip,v=>number(v,0,1440))&&
      optional(o.officeDaysPerWeek,v=>number(v,0,5))&&optional(o.annualWorkDays,v=>number(v,1,366))&&optional(o.workHoursPerDay,isWorkHoursPerDay)&&
      optional(o.annualWorkHours,v=>number(v,0,8760)));
}
const workspaceGates=(value:unknown,offers:JobOffer[],concepts:Concept[])=>{
  const current=offers.find(o=>o.isCurrent);
  return initializeConceptGates(value,concepts,current?annualizeGrossSalary(current.values,concepts):null);
};
export async function GET(request: Request){
  const access = await authorizeTool("job-offer-evaluator", request);
  if(!access)return reply({error:"Unauthorized"},401);
  try{
    const db=await database(access);
    const saved:Snapshot|null=await collection(db).findOne({_id:ID});
    if(saved){
      const concepts=upgradeDevelopmentDefaults(addTeamClimateDefault(refreshMarketDefault(saved.concepts.map(normalizeOfferConcept)).map(c=>renameClimateDefault({...c,name:mealLabel(c)})),saved.groups,saved.teamClimateIntroduced));
      return reply({offers:saved.offers,concepts,groups:saved.groups.map(g=>({...g,name:compensationLabel(g)})),fuel:readFuelSettings(saved.fuel),mealSaving:readMealSaving(saved.mealSaving),pendingEstimationPercent:readPendingEstimationPercent(saved.pendingEstimationPercent),gates:workspaceGates(saved.gates,saved.offers,concepts),revision:saved.revision});
    }
    // Reading the initial workspace never writes anything. The first explicit save creates the new record.
    const previous:Snapshot|null=await collection(db).findOne({_id:LEGACY_ID});
    let sourceOffers:JobOffer[],sourceConcepts:Concept[];
    if(previous){
      sourceOffers=previous.offers;
      sourceConcepts=previous.concepts.map(normalizeOfferConcept);
    }else{
      const [offers,concepts]=await Promise.all(
        ["offers","concepts"].map(name=>db.collection(name).find({}).toArray())
      );
      const clean=<T,>(rows:Array<Record<string,unknown>>)=>rows.map(({_id,...rest})=>{void _id;return rest as T;});
      sourceOffers=clean<JobOffer>(offers);
      sourceConcepts=(concepts.length?clean<Concept>(concepts):DEFAULT_CONCEPTS).map(normalizeOfferConcept);
    }
    const template=createDecisionPreset();
    const concepts=applyMarketCurve(template.concepts,[...MARKET_ANCHORS])??template.concepts;
    const migrated=copyOffersForDecisionPreset(sourceOffers,sourceConcepts);
    // Only the requested branch's isolated preview receives a starter example.
    // GET remains read-only; any existing user records take precedence.
    const preview=process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="feature/job-opportunity-tracker";
    const [reference,demo]=createDecisionDemoOffers();
    const offers=preview&&!migrated.length?[reference,previewOpportunity(demo)]:migrated;
    return reply({...template,concepts,offers,
      fuel:readFuelSettings(previous?.fuel),mealSaving:readMealSaving(previous?.mealSaving),pendingEstimationPercent:readPendingEstimationPercent(previous?.pendingEstimationPercent),gates:workspaceGates(undefined,offers,concepts),revision:null});
  }catch(error){
    console.error("GET job-offer workspace:",error);
    return reply({error:"No se pudieron cargar las ofertas"},503);
  }
}
export async function POST(request:Request){
  const access = await authorizeTool("job-offer-evaluator", request);
  if(!access)return reply({error:"Unauthorized"},401);
  try{
    const json=await request.text();
    if(json.length>1_500_000)return reply({error:"Ficha demasiado grande"},413);
    const data=JSON.parse(json) as Record<string,unknown>;
    if(!data||data.type!=="full_sync"||!validWorkspace(data)||!isDecisionGates(data.gates)||(data.fuel!==undefined&&!isFuelSettings(data.fuel))||(data.mealSaving!==undefined&&!isMealSaving(data.mealSaving))||(data.pendingEstimationPercent!==undefined&&!isPendingEstimationPercent(data.pendingEstimationPercent))||(data.revision!==null&&typeof data.revision!=="string"))return reply({error:"Datos no válidos"},400);
    const store=collection(await database(access));
    const revision=randomUUID();
    const snapshot={teamClimateIntroduced:true,offers:data.offers,concepts:data.concepts,groups:data.groups,gates:readDecisionGates(data.gates),revision,...(data.fuel===undefined?{}:{fuel:readFuelSettings(data.fuel)}),...(data.mealSaving===undefined?{}:{mealSaving:data.mealSaving}),...(data.pendingEstimationPercent===undefined?{}:{pendingEstimationPercent:data.pendingEstimationPercent})};
    if(data.revision===null){
      const existing=await store.findOne({_id:ID});
      if(existing)return reply({error:"Conflicto de versión"},409);
      const inserted=await store.updateOne({_id:ID,revision:null},{$set:snapshot},{upsert:true});
      if(inserted.upsertedCount!==1)return reply({error:"Conflicto de versión"},409);
    }else{
      const changed=await store.updateOne({_id:ID,revision:data.revision},{$set:snapshot});
      if(changed.modifiedCount!==1)return reply({error:"Conflicto de versión"},409);
    }
    return reply({success:true,revision});
  }catch(error){
    if(error && typeof error==="object" && "code" in error && error.code===11000)return reply({error:"Conflicto de versión"},409);
    if(error instanceof SyntaxError)return reply({error:"Datos no válidos"},400);
    console.error("POST job-offer workspace:",error);
    return reply({error:"No se pudo guardar en la nube"},503);
  }
}
