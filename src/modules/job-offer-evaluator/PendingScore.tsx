import type {ConceptPoints} from "./types";

export const isPendingScore = (item:ConceptPoints) => !item.isExtra && item.maxPoints>0 && item.points===null;
export const pendingScoreText = (count:number) => count===1?"1 dato pendiente":`${count} datos pendientes`;
