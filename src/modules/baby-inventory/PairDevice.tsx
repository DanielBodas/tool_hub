"use client";

import { useState } from "react";

export function PairDevice({ fingerprint }: { fingerprint: string | null }) {
  const [notice, setNotice] = useState("");
  const [waiting, setWaiting] = useState(false);
  async function create() {
    setWaiting(true); setNotice("");
    try {
      const r = await fetch("/api/baby-inventory/device", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (!r.ok) throw Error();
      window.location.reload();
    } catch {
      setNotice("No se pudo generar el código. Vuelve a entrar en ToolHub e inténtalo otra vez.");
      setWaiting(false);
    }
  }
  const button = "inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-bold text-primary-foreground";
  return <div className="mt-4 space-y-3 rounded-xl border border-border bg-muted/40 p-3 text-sm">
    <h2 className="font-bold">Vincular este navegador</h2>
    {!fingerprint ? <>
      <p className="text-muted-foreground">Tu PIN abre ToolHub. El inventario requiere una aprobación adicional la primera vez.</p>
      <button type="button" className={button} disabled={waiting} onClick={create}>{waiting ? "Generando…" : "Generar código de vinculación"}</button>
    </> : <>
      <p className="text-muted-foreground">Copia este código y envíaselo a dot para autorizar este navegador. No es tu PIN ni sirve para entrar desde otro sitio.</p>
      <code className="block break-all select-all rounded-lg bg-card p-2 text-sm">{fingerprint}</code>
      <button type="button" className={button} onClick={async () => {
        try { await navigator.clipboard.writeText(fingerprint); setNotice("Código copiado."); }
        catch { setNotice("Selecciona el código para copiarlo."); }
      }}>Copiar código</button>
    </>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}
