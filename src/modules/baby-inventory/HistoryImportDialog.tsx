"use client";

import { useState } from "react";
import { FileUp } from "lucide-react";
import { BabyDialog } from "./BabyDialog";
import { parseHistory, type HistoryRow } from "./historyImport";

export function HistoryImportDialog({ saving, error, onClose, onImport }: {
  saving: boolean; error: string; onClose: () => void; onImport: (rows: HistoryRow[]) => void;
}) {
  const [text, setText] = useState("");
  const [fileError, setFileError] = useState("");
  const [fileName, setFileName] = useState("");
  const parsed = parseHistory(text);
  return <BabyDialog title="Importar historial" closeLabel="Cerrar importación" onClose={onClose} closeDisabled={saving}
    icon={<span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary"><FileUp size={18} aria-hidden="true" /></span>}
    footer={<button type="button" className="min-h-11 w-full rounded-xl bg-primary px-2 text-sm font-bold text-primary-foreground disabled:opacity-45"
      disabled={saving || !parsed.rows.length || !!parsed.error} onClick={() => onImport(parsed.rows)}>
      {saving ? "Importando…" : parsed.rows.length ? `Importar ${parsed.rows.length} ${parsed.rows.length === 1 ? "oferta" : "ofertas"}` : "Importar ofertas"}
    </button>}>
    <div className="space-y-2">
      <label className="block rounded-xl border border-primary/15 bg-primary/5 p-2.5 text-sm font-bold">
        Elegir archivo
        <input type="file" accept=".tsv,.txt,text/tab-separated-values,text/plain" className="mt-1 block w-full min-w-0 max-w-full text-xs file:mr-2 file:min-h-11 file:rounded-lg file:border-0 file:bg-card file:px-2 file:text-sm file:font-semibold file:text-primary" onChange={async event => {
          const file = event.target.files?.[0];
          if (!file) return;
          setFileError("");
          if (file.size > 200000) { setFileError("El archivo es demasiado grande."); return; }
          try { setText(await file.text()); setFileName(file.name); }
          catch { setFileError("No se pudo leer el archivo."); }
        }} />
      </label>
      <label className="block text-xs font-semibold text-muted-foreground">
        O pega tu tabla
        <textarea value={text} onChange={event => { setText(event.target.value); setFileName(""); setFileError(""); }} maxLength={200000} rows={3}
          placeholder={"Modelo\tTienda\tUd\tPrecio\t€/Ud\tComentario"} className="mt-1 block w-full min-w-0 rounded-xl border border-border bg-background px-2 py-1.5 text-base" />
      </label>
      {fileName && <p className="truncate text-xs text-muted-foreground">{fileName}</p>}
      <p className="text-xs text-muted-foreground">Se guardan sin fecha ni compra. No cambian las cantidades del inventario.</p>
      {parsed.invalid.length > 0 && <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Se omiten las filas incompletas: {parsed.invalid.join(", ")}.</p>}
      {(error || fileError || parsed.error) && <p role="alert" className="text-sm text-destructive">{error || fileError || parsed.error}</p>}
    </div>
  </BabyDialog>;
}
