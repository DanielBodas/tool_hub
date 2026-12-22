/** A route transition has exactly one reveal: the settled destination.
 * While it is still loading, retain the previous scene. A bounded fallback
 * releases to ordinary navigation, never to a branded splash animation. */
export const ROUTE_PROGRESS_DELAY_MS = 300;
export const ROUTE_READY_SETTLE_MS = 90;
export const ROUTE_FALLBACK_MS = 3200;
export type RouteMotionPhase = "wait" | "animate" | "release";
export function routeMotionPhase(input: {
  elapsed: number; path: string; fromPath: string; toPath: string;
  ready: boolean; loading: boolean; target: boolean; readyFor: number;
}): RouteMotionPhase {
  const { elapsed, path, fromPath, toPath, ready, loading, target, readyFor } = input;
  if (path !== fromPath && path !== toPath) return "release";
  if (path === toPath && target && ready && !loading && readyFor >= ROUTE_READY_SETTLE_MS) return "animate";
  if (elapsed >= ROUTE_FALLBACK_MS) return "release";
  return "wait";
}
