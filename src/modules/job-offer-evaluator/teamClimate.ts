import type {Concept,ConceptGroup} from "./types.ts";

export const TEAM_CLIMATE="c_team_climate";
export const climateAnchors=[
  {score:0,label:"Tensión y reproches"},
  {score:5,label:"Trato correcto, con roces"},
  {score:10,label:"Confianza y apoyo"},
] as const;
export const climateHelp="Valora el trato, la confianza y la colaboración, también cuando hay presión. Puntúa la cantidad de trabajo y las urgencias en «Carga sostenible».";
export const climateObservation=(isCurrent:boolean)=>isCurrent?"Experiencia propia":"Estimación de la oferta";

export function teamClimateConcept(groupId:string):Concept{
  return {id:TEAM_CLIMATE,name:"Ambiente de trabajo",groupId,unit:"SCORE_10",type:"weighted_score",weight:2,isPositive:true,scoreMode:"personal",
    description:climateHelp};
}

export function addTeamClimateDefault(concepts:Concept[],groups:ConceptGroup[],introduced?:true):Concept[]{
  if(introduced||concepts.some(c=>c.id===TEAM_CLIMATE||/^(ambiente de trabajo|clima laboral|ambiente laboral|clima de equipo)$/i.test(c.name.trim())))return concepts;
  const related=concepts.find(c=>c.id==="c_workload"||c.id==="c_line_manager");
  const group=groups.find(g=>g.id===related?.groupId)??groups.find(g=>g.id==="g_environment"||g.id==="g_culture"||/entorno|ambiente|cultura/i.test(g.name));
  return group?[...concepts,teamClimateConcept(group.id)]:concepts;
}
