import {readPendingEstimationPercent} from "./salaryEstimation";
import {readMealSaving} from "./offerBenefits";
import {readDecisionGates,type DecisionGates} from "./decisionGates";
import {normalizeOfferConcept,readFuelSettings,type FuelSettings} from "./initialData";
import type {Concept,ConceptGroup,JobOffer} from "./types";

export type DecisionWorkspace={offers:JobOffer[]; concepts:Concept[]; groups:ConceptGroup[]; fuel:FuelSettings; mealSaving:number; pendingEstimationPercent:number; gates:DecisionGates};
export const exampleKey="toolhub_job_offer_decision_preview_v1_demo";

export function readDecisionExample(value:unknown):DecisionWorkspace|null {
  if(!value||typeof value!=="object")return null;
  const input=value as Partial<DecisionWorkspace>;
  if(!Array.isArray(input.offers)||!Array.isArray(input.concepts)||!Array.isArray(input.groups)||
    !input.offers.every(o=>o&&typeof o.id==="string"&&typeof o.title==="string"&&typeof o.company==="string"&&o.values&&typeof o.values==="object")||
    !input.concepts.every(c=>c&&typeof c.id==="string"&&typeof c.groupId==="string"&&typeof c.name==="string"&&typeof c.weight==="number")||
    !input.groups.every(g=>g&&typeof g.id==="string"&&typeof g.name==="string"))return null;
  return {offers:input.offers,concepts:input.concepts.map(normalizeOfferConcept),groups:input.groups,fuel:readFuelSettings(input.fuel),mealSaving:readMealSaving(input.mealSaving),pendingEstimationPercent:readPendingEstimationPercent(input.pendingEstimationPercent),gates:readDecisionGates(input.gates)};
}
