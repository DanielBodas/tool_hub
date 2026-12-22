/** A short route opening is one crossfade; a slower route fades into the
 * existing workspace loading surface. No new splash or mandatory wait. */
export const ROUTE_LOADING_GRACE_MS = 420;
export const ROUTE_FALLBACK_MS = 1600;
export type RouteMotionPhase = "wait" | "animate" | "release";
export function routeMotionPhase(input: {
  elapsed: number; path: string; fromPath: string; toPath: string;
  ready: boolean; loading: boolean; target: boolean;
}): RouteMotionPhase {
  const { elapsed, path, fromPath, toPath, ready, loading, target } = input;
  if (path !== fromPath && path !== toPath) return "release";
  if (path === toPath && target && (ready || (loading && elapsed >= ROUTE_LOADING_GRACE_MS))) return "animate";
  if (elapsed >= ROUTE_FALLBACK_MS) return path === toPath ? "animate" : "release";
  return "wait";
}
