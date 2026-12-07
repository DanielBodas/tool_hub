"use client";

import { useEffect, useRef } from "react";
import { mountWorkbench } from "./workbench";
import "./workbench.css";

export function OfferWorkbench({ scope }: { scope: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (root.current) return mountWorkbench(root.current, scope);
  }, [scope]);

  return (
    <div ref={root} className="offer-workbench">
      <main>
        <header className="hero">
          <span className="tag">TOOLHUB · COMPARADOR</span>
          <h1>Comparador de puestos</h1>
          <p>Una plantilla para todos tus puestos.</p>
        </header>
        <nav className="tabs" aria-label="Secciones">
          <button type="button" data-tab="offers">Mis ofertas</button>
          <button type="button" data-tab="compare">Comparar</button>
          <button type="button" data-tab="settings">Configuración</button>
        </nav>
        <section id="page" />
        <p id="storage-status" className="muted small smallfoot" role="status">
          Las fichas de esta versión se guardan en este navegador; no se sincronizan entre dispositivos.
        </p>
        <p className="small smallfoot">
          <a className="legacy-link" href="?view=legacy">Abrir el comparador anterior y sus datos</a>
        </p>
      </main>
      <dialog id="modal" aria-labelledby="modalHeading"><form id="modalForm" /></dialog>
    </div>
  );
}
