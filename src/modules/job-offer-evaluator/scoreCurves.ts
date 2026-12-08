import type {ScoreFunction, ScorePoint} from "./types";

export const MAX_SCORE_POINTS=10;
export const HYBRID_EXAMPLE:ReadonlyArray<ScorePoint>=[
  {value:0,score:0},{value:3,score:10},{value:5,score:5},
];

export function isScoreFunction(value:unknown):value is ScoreFunction {
  return value==="linear"||value==="curve"||value==="steps";
}

export function validScorePoints(value:unknown,min=-1e12,max=1e12):value is ScorePoint[] {
  if(!Array.isArray(value)||value.length<2||value.length>MAX_SCORE_POINTS)return false;
  const seen=new Set<number>();
  for(const point of value){
    if(!point||typeof point!=="object")return false;
    const {value:x,score}=point;
    if(typeof x!=="number"||!Number.isFinite(x)||x<min||x>max||seen.has(x)||
       typeof score!=="number"||!Number.isFinite(score)||score<0||score>10)return false;
    seen.add(x);
  }
  return true;
}

/** Clamp outside the anchors; interpolate across each adjacent pair or use its lower threshold. */
export function scoreAt(value:number,points:readonly ScorePoint[],kind:"curve"|"steps"):number|null {
  if(!Number.isFinite(value)||points.length<2)return null;
  const sorted=[...points].sort((a,b)=>a.value-b.value);
  const first=sorted[0],last=sorted[sorted.length-1];
  if(value<=first.value)return first.score;
  if(value>=last.value)return last.score;
  const i=sorted.findIndex(p=>p.value>value);
  const left=sorted[i-1],right=sorted[i];
  return kind==="steps"?left.score:left.score+(right.score-left.score)*(value-left.value)/(right.value-left.value);
}
