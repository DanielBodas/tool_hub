import type { Concept, ScorePoint } from "./types";
import {validScorePoints} from "./scoreCurves.ts";

export const MARKET_ANCHORS:ReadonlyArray<ScorePoint>=[
  {value:48000,score:0},{value:52000,score:3},{value:58000,score:5},{value:65000,score:8},{value:72000,score:10},
];

const previousDefault=[
  {value:55000,score:0},{value:70000,score:4},{value:85000,score:7},{value:95000,score:9},{value:110000,score:10},
];

/** Update the previous proposal only; preserve edits to a custom curve. */
export function refreshMarketDefault(concepts:Concept[]):Concept[] {
  return concepts.map(c=>{
    if(!marketCompatible(c)||c.scoreFunction!=="curve"||c.scorePoints?.length!==previousDefault.length)return c;
    const points=[...c.scorePoints].sort((a,b)=>a.value-b.value);
    return points.every((p,i)=>p.value===previousDefault[i].value&&p.score===previousDefault[i].score)
      ?{...c,scorePoints:MARKET_ANCHORS.map(p=>({...p}))}:c;
  });
}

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
