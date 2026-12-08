import {mealFields,equityFields,validateBenefitValues} from "./offerBenefits.ts";
import {confirmedOfficeDaysPerWeek,readAmount} from "./decisionMetrics.ts";
import {ALIGNMENT_ID,TRAINING_ID,alignmentConcept,trainingConcept,isTrainingAccess} from "./developmentRubric.ts";
import {teamClimateConcept} from "./teamClimate.ts";
import type {Concept,ConceptGroup,JobOffer} from "./types";

const DIRECT="g_direct", TIME="g_flexibility", ROLE="g_role", ENVIRONMENT="g_environment";
const GROUPS:readonly ConceptGroup[]=[
  {id:DIRECT,name:"Retribución y beneficios",description:"Fijo bruto, objetivos y beneficios, por separado.",color:"emerald",weight:30},
  {id:TIME,name:"Tiempo y conciliación",description:"Cuánto tiempo me cuesta el puesto y cuánto control tengo sobre mi jornada.",color:"indigo",weight:30},
  {id:ROLE,name:"Puesto y futuro",description:"Qué podré decidir, a quién dirigiré y hacia dónde me lleva este puesto.",color:"blue",weight:25},
  {id:ENVIRONMENT,name:"Entorno y estabilidad",description:"Cómo se trabaja, con quién y con qué estabilidad.",color:"amber",weight:15},
];

function opinion(id:string,groupId:string,name:string,weight:number,description:string):Concept{
  return {id,groupId,name,weight,description,unit:"SCORE_10",type:"weighted_score",isPositive:true,scoreMode:"personal"};
}

function extra(id:string,groupId:string,name:string,description:string,unit:Concept["unit"],type:Concept["type"],bonusPoints:number,scoreTen?:number):Concept{
  return {id,groupId,name,description,unit,type,weight:0,isPositive:true,scoreMode:"objective",optional:true,bonusPoints,scoreZero:0,scoreTen};
}

/** Each call is independent. A real current fixed salary calibrates the curve, not the minimum for a move. */
export function createDecisionPreset(referenceFixed?:number):{groups:ConceptGroup[]; concepts:Concept[]} {
  const ref=typeof referenceFixed==="number"&&Number.isFinite(referenceFixed)&&referenceFixed>=1000&&referenceFixed<=1e11?referenceFixed:60000;
  return {groups:GROUPS.map(g=>({...g})),concepts:[
    {
      id:"c_salary_base",groupId:DIRECT,name:"Salario bruto fijo anual",
      description:"Solo el fijo anual garantizado. El bonus y las ventajas se comparan por separado.",
      unit:"EUR_YEAR",type:"monetary_direct",weight:10,isPositive:true,scoreMode:"objective",scoreFunction:"curve",
      scorePoints:[{value:Math.round(ref*0.9),score:0},{value:ref,score:5},{value:Math.round(ref*1.15),score:8},{value:Math.round(ref*1.3),score:10}],
    },
    extra("c_bonus_annual",DIRECT,"Bonus objetivo","Importe bruto anual o porcentaje del fijo al alcanzar objetivos. No es dinero garantizado.", "EUR_YEAR","monetary_direct",2,10000),
    extra("c_pension",DIRECT,"Aportación empresarial a pensiones","Aportación anual de la empresa; es ahorro diferido, no sueldo disponible.","EUR_YEAR","monetary_direct",1,3000),
    extra("c_health",DIRECT,"Seguro médico que usaría","Marca Sí solo si lo ofrece la empresa y lo aprovecharías. No se convierte a salario.","BOOLEAN","weighted_score",1,1),
    extra("c_meal_vouchers",DIRECT,"Comida","Solo el valor que realmente aprovechas. No es sueldo.","EUR_MONTH","monetary_direct",1,150),
    {id:"c_sign_on",groupId:DIRECT,name:"Pago de incorporación",description:"Importe de una sola vez. No forma parte del salario recurrente.",unit:"CUSTOM",customUnit:"€ (pago único)",type:"weighted_score",weight:0,isPositive:true,scoreMode:"objective"},
    {
      id:"c_commute",groupId:TIME,name:"Trayecto al trabajo",
      description:"La nota combina tiempo semanal (75 %) y comodidad o previsibilidad del viaje (25 %). Los km sirven para estimar el gasto, no puntúan.",
      unit:"HOURS_WEEK",type:"weighted_score",objectiveSource:"commute_week",weight:4,isPositive:false,scoreMode:"both",personalWeight:25,scoreFunction:"curve",
      scorePoints:[{value:0,score:10},{value:2,score:8},{value:4,score:5},{value:6,score:2},{value:8,score:0}],
    },
    {
      id:"c_telework",groupId:TIME,name:"Teletrabajo",description:"Puntúa la modalidad que prefieres. Introduce los días habituales acordados, no un máximo sin confirmar.",
      unit:"DAYS_WEEK",type:"weighted_score",weight:3,isPositive:true,scoreMode:"objective",scoreFunction:"curve",
      scorePoints:[{value:0,score:0},{value:3,score:10},{value:5,score:5}],
    },
    opinion("c_schedule_flex",TIME,"Flexibilidad real de horario",3,"0: horario rígido · 5: algo de margen habitual · 10: puedes ajustar la jornada cuando lo necesitas."),
    {
      id:"c_vacation",groupId:TIME,name:"Vacaciones laborables",description:"Solo días laborables de vacaciones retribuidas. No se convierten a euros.",
      unit:"DAYS_YEAR",type:"weighted_score",weight:2,isPositive:true,scoreMode:"objective",scoreFunction:"curve",
      scorePoints:[{value:18,score:0},{value:22,score:5},{value:26,score:8},{value:30,score:10}],
    },
    opinion("c_team_direct",ROLE,"Equipo a cargo",4,"0: coordinación · 5: gestión directa parcial · 8: equipo propio · 10: estructuras y desarrollas el equipo."),
    opinion("c_role_autonomy",ROLE,"Autonomía y alcance",3,"0: ejecutas prioridades ajenas · 5: priorizas en tu área · 8: decides hoja de ruta y métricas · 10: decides estrategia y recursos."),
    alignmentConcept(ROLE),
    trainingConcept(ROLE),
    opinion("c_line_manager",ENVIRONMENT,"Responsable directo",3,"0: hay señales claras de falta de apoyo · 5: expectativas y trato razonables · 10: ejemplos de apoyo, confianza y criterio."),
    teamClimateConcept(ENVIRONMENT),
    opinion("c_workload",ENVIRONMENT,"Carga sostenible",2,"0: urgencias u horas extra habituales · 5: picos acotados · 10: ritmo sostenible y desconexión que se respeta."),
    opinion("c_role_stability",ENVIRONMENT,"Estabilidad del puesto",1,"0: continuidad incierta · 5: financiación o continuidad razonable · 10: rol estructural, con presupuesto y mandato confirmados."),
  ]};
}

/** The sample is synthetic and intentionally gives each role something to win on. */
export function createDecisionDemoOffers():JobOffer[] {
  return [
    {id:"decision-demo-current",title:"Puesto actual (ejemplo)",company:"Empresa A · ficticia",location:"Madrid",isCurrent:true,status:"current",
      workModality:"hibrido",officeDaysPerWeek:2,annualWorkHours:1720,annualWorkDays:220,commuteMinutesRoundTrip:48,commuteKmOneWay:15,
      values:{c_salary_base:60000,c_bonus_annual:2400,c_vacation:26,c_health:true,c_pension:1800,c_meal_vouchers:80,c_training:900,career_evidence_c_training:8,career_evidence_c_career_alignment:6,c_telework:3,c_direct_reports_confirmed:false},
      personalScores:{c_commute:8,c_schedule_flex:9,c_team_direct:0,c_role_autonomy:7,[ALIGNMENT_ID]:6,[TRAINING_ID]:8,c_line_manager:9,c_team_climate:8,c_workload:8,c_role_stability:8},
    },
    {id:"decision-demo-offer",title:"Nueva oferta (ejemplo)",company:"Empresa B · ficticia",location:"Madrid",isCurrent:false,status:"received",
      workModality:"hibrido",officeDaysPerWeek:3,annualWorkHours:1800,annualWorkDays:224,commuteMinutesRoundTrip:104,commuteKmOneWay:19,annualBonusPercent:10,
      values:{c_salary_base:78000,c_vacation:23,c_health:false,c_pension:0,c_meal_vouchers:110,c_sign_on:2500,c_training:1200,career_evidence_c_training:6,career_evidence_c_career_alignment:10,c_telework:2,c_direct_reports_confirmed:true},
      personalScores:{c_commute:4,c_schedule_flex:5,c_team_direct:10,c_role_autonomy:8,[ALIGNMENT_ID]:10,[TRAINING_ID]:6,c_line_manager:6,c_team_climate:6,c_workload:5,c_role_stability:7},
    },
  ];
}

const objectiveCompatible=(before:Concept|undefined)=>!!before&&before.scoreMode!=="personal"&&(!before.objectiveSource||before.objectiveSource==="value");

function compatibleValue(before:Concept|undefined,after:Concept,raw:unknown):number|boolean|null{
  if(!before||!objectiveCompatible(before))return null;
  if(after.unit==="BOOLEAN"){
    if(before.unit!=="BOOLEAN")return null;
    return typeof raw==="boolean"?raw:raw===0||raw===1?Boolean(raw):null;
  }
  const value=readAmount(raw,after.unit==="DAYS_YEAR"?366:Infinity);
  if(value===null)return null;
  if(before.unit===after.unit&&(after.unit!=="CUSTOM"||before.customUnit===after.customUnit))return value;
  if(before.unit==="EUR_MONTH"&&after.unit==="EUR_YEAR")return readAmount(value*12);
  if(before.unit==="EUR_YEAR"&&after.unit==="EUR_MONTH")return value/12;
  return null;
}

/** Start the comparison from compatible observations only; never reinterpret an old subjective score. */
export function copyOffersForDecisionPreset(offers:readonly JobOffer[],previousConcepts:readonly Concept[]):JobOffer[]{
  const previous=new Map(previousConcepts.map(c=>[c.id,c]));
  const {concepts}=createDecisionPreset();
  const oldTrip=previous.get("c_commute");
  const bonusBefore=previous.get("c_bonus_annual");
  const salaryBefore=previous.get("c_salary_base");
  const bonusCanConvert=objectiveCompatible(bonusBefore)&&(bonusBefore?.unit==="EUR_YEAR"||bonusBefore?.unit==="EUR_MONTH")&&
    objectiveCompatible(salaryBefore)&&(salaryBefore?.unit==="EUR_YEAR"||salaryBefore?.unit==="EUR_MONTH");
  return offers.map(offer=>{
    const values:JobOffer["values"]={},personalScores:Record<string,number>={},conceptNotes:Record<string,string>={};
    const legacyMinutes=!oldTrip||oldTrip.objectiveSource==="commute_time"||
      ((!oldTrip.objectiveSource||oldTrip.objectiveSource==="value")&&oldTrip.unit==="MINUTES_DAY");
    const commuteMinutesRoundTrip=readAmount(offer.commuteMinutesRoundTrip,1440)
      ??(legacyMinutes?readAmount(offer.values?.c_commute,1440):null)??undefined;
    if(typeof offer.values?.c_direct_reports_confirmed==="boolean")values.c_direct_reports_confirmed=offer.values.c_direct_reports_confirmed;
    const telework=readAmount(offer.values?.c_telework,5);
    if(telework!==null&&Number.isInteger(telework))values.c_telework=telework;
    for(const to of concepts){
      const before=previous.get(to.id);
      if(!before)continue;
      if(to.id===TRAINING_ID&&(isTrainingAccess(before)||(objectiveCompatible(before)&&(before.unit==="EUR_YEAR"||before.unit==="EUR_MONTH")))){
        const annualBudget=readAmount(offer.values?.[TRAINING_ID]);
        if(annualBudget!==null)values[TRAINING_ID]=annualBudget*(before.unit==="EUR_MONTH"?12:1);
      }
      const sameRubric=before.name===to.name&&before.description===to.description&&before.unit===to.unit&&
        before.scoreMode===to.scoreMode&&(before.objectiveSource??"value")===(to.objectiveSource??"value");
      if(to.id!=="c_commute"&&to.id!=="c_telework"&&to.scoreMode!=="personal"){
        const value=compatibleValue(before,to,offer.values?.[to.id]);
        // Medical coverage offered is not the same as a benefit the person would use.
        if(value!==null&&(to.id!=="c_health"||!value||sameRubric))values[to.id]=value;
      }
      const rating=readAmount(offer.personalScores?.[to.id],10);
      if(sameRubric&&rating!==null)personalScores[to.id]=rating;
      const note=offer.conceptNotes?.[to.id];
      if(note&&(sameRubric||Object.hasOwn(values,to.id)||to.id==="c_commute"))conceptNotes[to.id]=note;
    }
    if(validateBenefitValues(offer.values??{})){
      for(const key of [...Object.values(mealFields),...Object.values(equityFields)]){
        const value=offer.values?.[key];if(typeof value==="number")values[key]=value;
      }
    }
    const percent=bonusCanConvert?(offer.annualBonusPercent===null?null:readAmount(offer.annualBonusPercent)??undefined):undefined;
    if(percent!==undefined)delete values.c_bonus_annual;
    const patternKnown=confirmedOfficeDaysPerWeek(offer)!==null;
    return {...offer,workModality:patternKnown?offer.workModality:undefined,officeDaysPerWeek:patternKnown?offer.officeDaysPerWeek:undefined,
      commuteMinutesRoundTrip,annualBonusPercent:percent,values,personalScores,conceptNotes};
  });
}
