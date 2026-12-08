import type { Concept, ScorePoint } from "./types";
import {validScorePoints} from "./scoreCurves.ts";

export const MARKET_DATE="8 dic 2026";
export const MARKET_ANCHORS:ReadonlyArray<ScorePoint>=[
  {value:55000,score:0},{value:70000,score:4},{value:85000,score:7},{value:95000,score:9},{value:110000,score:10},
];

export const MARKET_SOURCES=[
  {name:"Producto en España · Be Product",amount:"64.000 € mediana Senior PM",url:"https://www.beproduct.es/informe-salarios"},
  {name:"IA en Madrid · Luzia",amount:"70.000–90.000 € brutos/año",url:"https://luzia.teamtailor.com/jobs/8670728-product-manager-ai"},
  {name:"Producto remoto, Europa sur · n8n",amount:"100.900–119.200 € + equity",url:"https://jobs.ashbyhq.com/n8n/98d8bc2f-ee58-4732-8977-61a761aac8b0/"},
] as const;

export function marketCompatible(concept:Concept|undefined):concept is Concept {
  return !!concept&&concept.id==="c_salary_base"&&concept.unit==="EUR_YEAR"&&
    (!concept.objectiveSource||concept.objectiveSource==="value")&&(!concept.scoreMode||concept.scoreMode==="objective")&&!concept.optional;
}

export function validMarketCurve(points:unknown):points is ScorePoint[] {
  return validScorePoints(points,0,1e12)&&points.every(({value,score},i)=>i===0||(value>points[i-1].value&&score>=points[i-1].score));
}

export function applyMarketCurve(concepts:Concept[],points:ScorePoint[]):Concept[]|null {
  if(!validMarketCurve(points)||!concepts.some(marketCompatible))return null;
  return concepts.map(c=>marketCompatible(c)?{...c,scoreFunction:"curve",scorePoints:points.map(p=>({...p}))}:c);
}
