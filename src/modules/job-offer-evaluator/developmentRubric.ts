import type {Concept} from "./types.ts";

export const TRAINING_ID="c_training";
export const TRAINING_NAME="Acceso a formación";
export const ALIGNMENT_ID="c_career_alignment";
export const ALIGNMENT_NAME="Encaje con mi desarrollo profesional";
const TRAINING_HELP="Puntúa el acceso real a aprender. El presupuesto, si lo conoces, se puede anotar aparte y no determina la nota.";
const ALIGNMENT_HELP="Valora si el puesto te acerca a liderar un equipo y a trabajar en digital: datos, IA, automatización o productos digitales. No basta con que aparezca en la descripción.";

export function trainingConcept(groupId:string):Concept{
  return {id:TRAINING_ID,name:TRAINING_NAME,groupId,unit:"SCORE_10",type:"weighted_score",weight:2,isPositive:true,scoreMode:"personal",description:TRAINING_HELP};
}
export function alignmentConcept(groupId:string):Concept{
  return {id:ALIGNMENT_ID,name:ALIGNMENT_NAME,groupId,unit:"SCORE_10",type:"weighted_score",weight:6,isPositive:true,scoreMode:"personal",description:ALIGNMENT_HELP};
}
export const isTrainingAccess=(c?:Concept)=>c?.id===TRAINING_ID&&c.name===TRAINING_NAME&&c.scoreMode==="personal"&&c.unit==="SCORE_10";

export function upgradeDevelopmentDefaults(concepts:Concept[]):Concept[]{
  const hasAlignment=concepts.some(c=>c.id===ALIGNMENT_ID);
  return concepts.flatMap(c=>{
    if(c.id===TRAINING_ID&&c.name==="Presupuesto de formación"&&c.unit==="EUR_YEAR"&&(c.scoreMode??"objective")==="objective"){
      return [{...trainingConcept(c.groupId),weight:c.weight>0?c.weight:2}];
    }
    if(c.id==="c_growth"&&c.name==="Trayectoria hacia producto, IA o datos"&&c.scoreMode==="personal"){
      return hasAlignment?[]:[{...alignmentConcept(c.groupId),weight:Math.max(c.weight,6)}];
    }
    return [c];
  });
}
