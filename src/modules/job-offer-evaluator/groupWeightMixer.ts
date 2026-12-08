/** One unit is one percentage point. Apportioning whole units keeps the total at 100%. */
export const BUDGET = 100;
export type MixerRow = {id:string; units:number; locked:boolean};

// Largest remainders preserve proportions while keeping the exact budget.
// Resolve ties by the existing group order, including for legacy fractional shares.
function apportion(total:number, weights:number[]):number[] {
  const sum=weights.reduce((a,b)=>a+b,0);
  const quotas=weights.map(w=>sum ? total*w/sum : total/weights.length);
  const parts=quotas.map(Math.floor);
  const remainder=total-parts.reduce((a,b)=>a+b,0);
  const order=quotas.map((q,i)=>({i,decimal:Math.round((q-parts[i])*1e10)})).sort((a,b)=>b.decimal-a.decimal||a.i-b.i);
  for(const {i} of order.slice(0,remainder)) parts[i]++;
  return parts;
}

export function startMix(groups:{id:string; share:number; locked:boolean}[]):MixerRow[] {
  const shares=apportion(BUDGET,groups.map(g=>g.share));
  return groups.map(({id,locked},i)=>({id,locked,units:shares[i]}));
}

export function sliderBounds(rows:MixerRow[],id:string):{min:number;max:number} {
  const row=rows.find(r=>r.id===id);
  if(!row||row.locked||!rows.some(r=>r.id!==id&&!r.locked)) return {min:row?.units??0,max:row?.units??0};
  return {min:0,max:BUDGET-rows.reduce((sum,r)=>sum+(r.locked?r.units:0),0)};
}

export function moveSlider(rows:MixerRow[],id:string,next:number):MixerRow[] {
  const {min,max}=sliderBounds(rows,id);
  if(min===max||!Number.isFinite(next)) return rows;
  const units=Math.min(max,Math.max(min,Math.round(next)));
  const other=rows.filter(r=>r.id!==id&&!r.locked);
  const shares=apportion(max-units,other.map(r=>r.units));
  const split=new Map(other.map((r,i)=>[r.id,shares[i]]));
  return rows.map(r=>r.id===id?{...r,units}:r.locked?r:{...r,units:split.get(r.id)!});
}

/** Parse a whole percentage without rounding or accepting decimal input. */
export function parseWeightUnits(text:string):number|null {
  const clean=text.trim();
  if(!/^\d{1,3}$/.test(clean))return null;
  const units=Number(clean);
  return units<=BUDGET?units:null;
}
