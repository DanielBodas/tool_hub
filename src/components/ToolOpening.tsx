/**
 * A readiness signal, not another splash. ToolHub's root layout displays
 * the same loader for the route fallback and any initial client request.
 */
export function ToolOpening({ phase = "data" }: { phase?: "route" | "data" }) {
  return <span className="hidden" aria-hidden="true" data-tool-opening={phase} />;
}

export function ToolRoutePending() {
  return <ToolOpening phase="route" />;
}
