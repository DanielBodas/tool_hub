/** Percentage of the reference score used for pending offer criteria, only in salary simulations. */
export const DEFAULT_PENDING_ESTIMATION_PERCENT=50;
export function isPendingEstimationPercent(value:unknown):value is number {
  return typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<=100;
}
export function readPendingEstimationPercent(value:unknown):number {
  return isPendingEstimationPercent(value)?value:DEFAULT_PENDING_ESTIMATION_PERCENT;
}
