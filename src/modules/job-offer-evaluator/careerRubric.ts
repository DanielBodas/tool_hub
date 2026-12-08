import type {Concept,JobOffer} from "./types.ts";
import {ALIGNMENT_ID,ALIGNMENT_NAME,TRAINING_ID,TRAINING_NAME} from "./developmentRubric.ts";

export type CareerLevel={score:number; label:string; evidence:string; direct?:boolean};
const RUBRICS:Record<string,{name:string; levels:readonly CareerLevel[]}>={
  c_team_direct:{name:"Equipo a cargo",levels:[
    {score:0,label:"Sin personas a cargo",evidence:"Si coordinas trabajo entre equipos sin ser su responsable jerárquico, elige Gestión transversal.",direct:false},
    {score:3,label:"Gestión transversal",evidence:"Coordinas equipos, áreas o proveedores sin personas a cargo directo.",direct:false},
    {score:5,label:"Personas a cargo, alcance parcial",evidence:"Hay relación jerárquica confirmada, con parte de la gestión delegada.",direct:true},
    {score:8,label:"Equipo propio y estable",evidence:"Responsabilidad directa sobre objetivos, desarrollo y desempeño.",direct:true},
    {score:10,label:"Construyes el equipo",evidence:"Además de gestionar, decides estructura, necesidades de contratación y desarrollo.",direct:true},
  ]},
  c_role_autonomy:{name:"Autonomía y alcance",levels:[
    {score:0,label:"Ejecutas prioridades ajenas",evidence:"La hoja de ruta la define otro equipo; organizas entregas."},
    {score:5,label:"Priorizas en un ámbito acotado",evidence:"Puedes ordenar el trabajo y negociar entregas, con estrategia definida."},
    {score:8,label:"Decides hoja de ruta y métricas",evidence:"Tienes un área de producto y respondes de sus resultados."},
    {score:10,label:"Mandato sobre estrategia y recursos",evidence:"Decides inversiones, recursos y prioridades entre equipos y respondes del impacto."},
  ]},
  [ALIGNMENT_ID]:{name:ALIGNMENT_NAME,levels:[
    {score:0,label:"No me acerca a ninguno",evidence:"No hay una vía clara hacia jefatura de equipo ni hacia trabajo digital."},
    {score:3,label:"Posibilidad sin concretar",evidence:"Hay intención o exposición, pero sin responsabilidades ni plan claro."},
    {score:6,label:"Una de las dos vías es real",evidence:"Hay una oportunidad concreta para liderar un equipo o trabajar en digital."},
    {score:8,label:"Una vía real y un plan para la otra",evidence:"Una está en el puesto y la otra tiene pasos, apoyo o un horizonte concreto."},
    {score:10,label:"Liderazgo y digital desde el puesto",evidence:"Lideras personas y tienes responsabilidad real en datos, IA, automatización o producto digital."},
  ]},
  [TRAINING_ID]:{name:TRAINING_NAME,levels:[
    {score:0,label:"No ofrecen formación",evidence:"La empresa confirma que no dispone de medios. Si no lo sabes, deja pendiente."},
    {score:5,label:"Formación interna",evidence:"Hay cursos, mentoría o una academia interna a la que podrás acceder."},
    {score:6,label:"Formación externa",evidence:"Hay acceso a cursos o certificaciones externas con apoyo de la empresa, aunque no indiquen presupuesto."},
    {score:8,label:"Formación interna y externa",evidence:"Puedes aprovechar ambos tipos de formación."},
    {score:10,label:"Formación con tiempo reservado",evidence:"Hay formación útil y tiempo de jornada reservado o un plan de desarrollo que se lleva a cabo."},
  ]},
  c_growth:{name:"Trayectoria hacia producto, IA o datos",levels:[
    {score:0,label:"No desarrolla la capacidad objetivo",evidence:"El trabajo no da acceso real a producto técnico, automatización, datos o IA."},
    {score:3,label:"Contacto, sin responsabilidad",evidence:"Participas en formación, pruebas o reuniones, pero no eres responsable de una entrega."},
    {score:6,label:"Entregas un piloto con usuarios",evidence:"Hay un problema, usuarios, datos y tiempo asignado para construir y probar una solución."},
    {score:8,label:"Llevas una capacidad a producción",evidence:"Responsabilidad sobre el lanzamiento y la medición de adopción, calidad, coste o tiempo ahorrado."},
    {score:10,label:"Escalas un producto con resultados",evidence:"El producto se usa en varios equipos o clientes y decides la siguiente inversión con resultados medidos."},
  ]},
};

export function careerLevels(concept:Concept):readonly CareerLevel[]|undefined {
  const match=Object.hasOwn(RUBRICS,concept.id)?RUBRICS[concept.id]:undefined;
  return concept.scoreMode==="personal"&&concept.unit==="SCORE_10"&&match?.name===concept.name?match.levels:undefined;
}

export function careerLevelForOffer(concept:Concept,offer:JobOffer):CareerLevel|undefined {
  const score=offer.personalScores?.[concept.id];
  if(score===undefined||offer.values?.[`career_evidence_${concept.id}`]!==score)return;
  return careerLevels(concept)?.find(level=>level.score===score);
}
