import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import clientPromise from "@/lib/mongodb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { cookies } from "next/headers";
import { loadAllToolEnvs } from "@/lib/env";
import { isUserAllowedForTool } from "@/lib/toolAccess";
import { DEFAULT_OFFERS, DEFAULT_CONCEPTS, DEFAULT_GROUPS, DEFAULT_FUEL_SETTINGS, isFuelSettings, normalizeOfferConcept, readFuelSettings, type FuelSettings } from "@/modules/job-offer-evaluator/initialData";
import type { Concept, ConceptGroup, JobOffer } from "@/modules/job-offer-evaluator/types";

loadAllToolEnvs();
const TOOL = "job-offer-evaluator";
const ID = "comparison-workspace";
type Workspace = {offers:JobOffer[]; concepts:Concept[]; groups:ConceptGroup[];fuel:FuelSettings};
const defaults: Workspace = {offers:DEFAULT_OFFERS, concepts:DEFAULT_CONCEPTS, groups:DEFAULT_GROUPS,fuel:DEFAULT_FUEL_SETTINGS};
type Snapshot = Workspace & {_id:string; revision:string};
async function canAccess() {
  const session=await getServerSession(authOptions);
  if (session && isUserAllowedForTool(TOOL,session.user?.email,session.user?.role)) return true;
  return (await cookies()).get(`auth_tool_${TOOL}`)?.value==="true";
}
async function database(){
  if(process.env.VERCEL && !process.env.MONGODB_URI) throw Error("Missing database configuration");
  return (await clientPromise).db(process.env.JOB_OFFER_EVALUATOR_DB_NAME || TOOL);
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
function object(v:unknown){return !!v&&typeof v==="object"&&!Array.isArray(v);}
function validWorkspace(data:Record<string,unknown>){
  if(!validItems(data.groups,150)||!validItems(data.concepts,500)||!validItems(data.offers,500))return false;
  const groups=new Set(data.groups.map(g=>g.id));
  return data.groups.every(g=>typeof g.name==="string"&&typeof g.color==="string")&&
    data.concepts.every(c=>groups.has(c.groupId)&&typeof c.name==="string"&&Number.isFinite(c.weight))&&
    data.offers.every(o=>typeof o.title==="string"&&typeof o.company==="string"&&object(o.values)&&
      (o.commuteMinutesRoundTrip===undefined||(typeof o.commuteMinutesRoundTrip==="number"&&Number.isFinite(o.commuteMinutesRoundTrip)&&o.commuteMinutesRoundTrip>=0&&o.commuteMinutesRoundTrip<=1440)));
}
export async function GET(){
  if(!await canAccess())return reply({error:"Unauthorized"},401);
  try{
    const db=await database();
    const saved:Snapshot|null=await collection(db).findOne({_id:ID});
    if(saved) return reply({offers:saved.offers,concepts:saved.concepts.map(normalizeOfferConcept),groups:saved.groups,fuel:readFuelSettings(saved.fuel),revision:saved.revision});
    // Read existing records without modifying the original collections.
    const [offers,concepts,groups]=await Promise.all(
      ["offers","concepts","groups"].map(name=>db.collection(name).find({}).toArray())
    );
    const clean=(rows:Array<Record<string,unknown>>)=>rows.map(row=>Object.fromEntries(Object.entries(row).filter(([k])=>k!=="_id")));
    const legacyExists=offers.length>0||concepts.length>0||groups.length>0;
    return legacyExists
      ? reply({offers:clean(offers),concepts:(clean(concepts) as unknown as Concept[]).map(normalizeOfferConcept),groups:groups.length?clean(groups):defaults.groups,fuel:DEFAULT_FUEL_SETTINGS,revision:null})
      : reply({...defaults,revision:null});
  }catch(error){
    console.error("GET job-offer workspace:",error);
    return reply({...defaults,isFallback:true,revision:null});
  }
}
export async function POST(request:Request){
  if(!await canAccess())return reply({error:"Unauthorized"},401);
  try{
    const json=await request.text();
    if(json.length>1_500_000)return reply({error:"Ficha demasiado grande"},413);
    const data=JSON.parse(json) as Record<string,unknown>;
    if(!data||data.type!=="full_sync"||!validWorkspace(data)||(data.fuel!==undefined&&!isFuelSettings(data.fuel))||(data.revision!==null&&typeof data.revision!=="string"))return reply({error:"Datos no válidos"},400);
    const store=collection(await database());
    const revision=randomUUID();
    const snapshot={offers:data.offers,concepts:data.concepts,groups:data.groups,revision,...(data.fuel===undefined?{}:{fuel:readFuelSettings(data.fuel)})};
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
