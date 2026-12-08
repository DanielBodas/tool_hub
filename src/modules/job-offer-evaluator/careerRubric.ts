import type {Concept} from "./types";

export type CareerLevel={score:number; label:string; evidence:string; direct?:boolean};
const RUBRICS:Record<string,{name:string; levels:readonly CareerLevel[]}>={
  c_team_direct:{name:"Equipo a cargo",levels:[
    {score:0,label:"Sin personas a cargo",evidence:"Coordinación transversal o equipo prestado; sin responsabilidad sobre las personas.",direct:false},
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

export const CAREER_PATHS=[
  {label:"Aplicar ya",role:"Senior Technical PM / Product Lead industrial B2B",amount:"85–95 mil €",summary:"Prioriza plataforma, automatización o datos aplicados a operaciones. Demuestra decisiones de producto y aporta dos métricas antes/después."},
  {label:"Salto en 6–12 meses",role:"Senior Product Manager de Data / IA aplicada",amount:"90–100 mil €",summary:"Entrega una solución con usuarios reales, mide adopción, calidad y coste, y deja claras tus decisiones sobre qué lanzar o descartar."},
  {label:"Objetivo selectivo · 12–24 meses",role:"Senior PM / Product Lead internacional de plataforma o IA",amount:"100–120 mil €",summary:"Acredita impacto sostenido en varios equipos o clientes y dominio de plataforma. Para un puesto de gestión, demuestra además responsabilidad directa sobre personas."},
] as const;
