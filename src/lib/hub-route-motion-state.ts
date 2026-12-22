/** Tool entry moves the title and reveals the original branded splash on one
 * clock, independent of server/data delays; return moves directly to the
 * measured catalog title. The splash then dissolves into ready content. */
export const ROUTE_PROGRESS_DELAY_MS = 300;
export const ROUTE_READY_SETTLE_MS = 80;
export const ROUTE_TITLE_GRACE_MS = 220;
export const ROUTE_COMMITTED_GRACE_MS = 360;
export const ROUTE_BODY_FALLBACK_MS = 6500;
export const ROUTE_FALLBACK_MS = 10000;
export type RouteMotionPhase = "wait" | "animate" | "title" | "release";
export type RouteMotionInput = {
  direction: "open" | "back";
  elapsed: number; path: string; fromPath: string; toPath: string;
  ready: boolean; loading: boolean; target: boolean; readyFor: number;
};
export function routeMotionPhase(input: RouteMotionInput): RouteMotionPhase {
  const { direction, elapsed, path, fromPath, toPath, ready, loading, target, readyFor } = input;
  if (path !== fromPath && path !== toPath) return "release";
  const settled = path === toPath && ready && !loading && readyFor >= ROUTE_READY_SETTLE_MS;
  if (settled && target) return direction === "open" ? "title" : "animate";
  const titleGrace = path === toPath ? ROUTE_COMMITTED_GRACE_MS : ROUTE_TITLE_GRACE_MS;
  if (direction === "open" && target && elapsed >= titleGrace) return "title";
  // A loaded catalog may not contain the corresponding card (access removed).
  if (settled && !target && elapsed >= ROUTE_TITLE_GRACE_MS) return "release";
  if (elapsed >= ROUTE_FALLBACK_MS) return "release";
  return "wait";
}
export type BodyMotionPhase = "wait" | "reveal" | "release";
export function routeBodyPhase(input: RouteMotionInput): BodyMotionPhase {
  const { elapsed, path, fromPath, toPath, ready, loading, readyFor } = input;
  if (path !== fromPath && path !== toPath) return "release";
  if (path === toPath && ready && !loading && readyFor >= ROUTE_READY_SETTLE_MS) return "reveal";
  // The title has already arrived. After the safety deadline hand control
  // back to the real loading latch, which keeps the same branded splash.
  if (path === toPath && elapsed >= ROUTE_BODY_FALLBACK_MS) return "reveal";
  if (elapsed >= ROUTE_FALLBACK_MS) return "release";
  return "wait";
}
