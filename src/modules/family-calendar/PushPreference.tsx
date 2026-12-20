"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { disableFamilyPush, enableFamilyPush, getFamilyPushState, supportsFamilyPush, type FamilyPushState } from "./pushClient";

export function PushPreference() {
  const [state, setState] = useState<FamilyPushState>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    getFamilyPushState().then((next) => {
      if (alive) setState(next);
    }).catch(() => {
      if (alive) setError("No se pudo consultar la suscripción de este dispositivo.");
    });
    return () => { alive = false; };
  }, []);
  if (!state?.publicKey) return error ? <p className="fc-error" role="alert">{error}</p> : null;
  if (!supportsFamilyPush()) return <p className="fc-hint">Para recibir avisos en iPhone, añade esta vista previa a la pantalla de inicio y ábrela desde su icono.</p>;
  return <div>
    <button className="fc-soft" type="button" disabled={running} onClick={async () => {
      setRunning(true);
      setError("");
      try {
        if (state.subscribed) await disableFamilyPush();
        else await enableFamilyPush(state.publicKey!);
        setState(await getFamilyPushState());
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo cambiar el aviso.");
      } finally { setRunning(false); }
    }}>{state.subscribed ? <BellOff size={16} /> : <Bell size={16} />}{running ? "Actualizando…" : state.subscribed ? "Desactivar avisos en este dispositivo" : "Activar avisos del domingo"}</button>
    <p className="fc-hint">Solo se envían si queda alguna recogida sin cubrir la semana siguiente. No incluye nombres ni detalles en la pantalla de bloqueo.</p>
    {error && <p className="fc-error" role="alert">{error}</p>}
  </div>;
}
