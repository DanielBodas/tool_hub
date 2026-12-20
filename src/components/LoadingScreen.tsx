import { BrandLogo } from "./BrandLogo";

/** The shared presentation, only mounted by ToolHub layout or route boundaries. */
export function LoadingScreen() {
  return (
    <div className="hub-loading flex-1 w-full" role="status" aria-busy="true">
      <BrandLogo className="hub-loading-mark" aria-hidden="true" />
      <p className="hub-loading-title">Cargando…</p>
      <span className="hub-loading-track" aria-hidden="true"><span /></span>
    </div>
  );
}
