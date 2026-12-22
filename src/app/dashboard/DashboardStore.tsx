"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { beginHubRouteMotion, isNormalHubNavigation } from "@/lib/hub-route-motion";
import {
  ArrowRight, Baby, BriefcaseBusiness, Clock3, Grid2X2, Heart, List,
  Package, PiggyBank, Scale, Search, SlidersHorizontal, X,
} from "lucide-react";
import { initialPreferences, readPreferences, savePreferences, searchKey, type HubPreferences } from "./preferences";

type HubTool = { id: string; name: string; shortName?: string; description: string; category: string; href: string };
type Sort = "name" | "plays" | "category";
const icons = { Familia: Baby, "Carrera y Empleo": BriefcaseBusiness, Finanzas: PiggyBank, Salud: Scale };
const compare = new Intl.Collator("es", { sensitivity: "base" }).compare;

function ToolIcon({ category }: { category: string }) {
  const Icon = icons[category as keyof typeof icons] ?? Package;
  return <span className="hub-tool-icon"><Icon size={20} aria-hidden="true" /></span>;
}

function ToolCard({ tool, favorite, onFavorite, onLaunch }: { tool: HubTool; favorite: boolean; onFavorite: () => void; onLaunch: () => void }) {
  return (
    <li className="hub-surface hub-tool-card">
      <Link href={tool.href} className="hub-tool-link" onClick={event => {
        if (isNormalHubNavigation(event)) beginHubRouteMotion(tool.id, "open", event.currentTarget.querySelector<HTMLElement>("[data-hub-tool-title]"), "card");
        onLaunch();
      }} aria-label={`Abrir ${tool.name}`}>
        <ToolIcon category={tool.category} />
        <div className="hub-tool-copy">
          <h2 className="hub-tool-name" data-hub-tool-title={tool.id} data-hub-title-kind="card">{tool.name}</h2>
          <span className="hub-tool-category">{tool.category}</span>
          <span className="hub-tool-description">{tool.description}</span>
        </div>
        <ArrowRight className="hub-tool-arrow" size={17} aria-hidden="true" />
      </Link>
      <button type="button" className="hub-icon hub-favorite" aria-label={`Favorito: ${tool.name}`} aria-pressed={favorite} onClick={onFavorite}>
        <Heart size={18} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
      </button>
    </li>
  );
}

export default function DashboardStore({ tools }: { tools: HubTool[] }) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const current = useRef(initialPreferences);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sort, setSort] = useState<Sort>("name");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        current.current = readPreferences(localStorage);
        setPreferences(current.current);
      } catch { /* localStorage may be unavailable in private mode. */ }
      finally { setPreferencesReady(true); }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function update(transform: (previous: HubPreferences) => HubPreferences) {
    const next = transform(current.current);
    current.current = next;
    setPreferences(next);
    try { savePreferences(localStorage, next); } catch { /* best effort */ }
  }

  const favoriteIds = new Set(preferences.favorites);
  const recent = tools.find(t => t.id === preferences.recent);
  const categories = [...new Set(tools.map(t => t.category).filter(Boolean))].sort(compare);
  const query = searchKey(search);
  const favoriteCount = tools.filter(tool => favoriteIds.has(tool.id)).length;
  const filtered = tools.filter(t =>
    (!onlyFavorites || favoriteIds.has(t.id)) && (!category || category === t.category) &&
    (!query || searchKey(`${t.name} ${t.shortName ?? ""} ${t.category} ${t.description}`).includes(query)),
  ).sort((a, b) => (
    (sort === "plays" ? (preferences.plays[b.id] ?? 0) - (preferences.plays[a.id] ?? 0) :
      sort === "category" ? compare(a.category, b.category) : 0) || compare(a.name, b.name)
  ));

  function launch(id: string) {
    update(previous => ({
      ...previous, plays: { ...previous.plays, [id]: (previous.plays[id] ?? 0) + 1 }, recent: id,
    }));
  }
  function favorite(id: string) {
    update(previous => ({
      ...previous,
      favorites: previous.favorites.includes(id) ? previous.favorites.filter(item => item !== id) : [...previous.favorites, id],
    }));
  }
  function clearFilters() {
    setSearch("");
    setCategory("");
    setOnlyFavorites(false);
  }
  const hasFilters = !!(query || category || onlyFavorites);

  return (
    <div className="hub-dashboard" data-hub-dashboard="" data-hub-dashboard-ready={preferencesReady}>
      <section className="hub-catalog" aria-labelledby="hub-dashboard-title">
        <div className="hub-list-caption">
          <h1 id="hub-dashboard-title">Tus herramientas</h1>
          {recent && <Link className="hub-recent" href={recent.href} onClick={event => {
            if (isNormalHubNavigation(event)) beginHubRouteMotion(recent.id, "open", event.currentTarget.querySelector<HTMLElement>("[data-hub-tool-title]"), "recent");
            launch(recent.id);
          }} aria-label={`Volver a ${recent.name}`}>
            <Clock3 size={15} aria-hidden="true" />
            <span><small>Último acceso</small><strong data-hub-tool-title={recent.id} data-hub-title-kind="recent">{recent.shortName ?? recent.name}</strong></span>
          </Link>}
        </div>
        <div className="hub-surface hub-toolbar">
          <div className="hub-search">
            <Search size={19} aria-hidden="true" />
            <label htmlFor="hub-search" className="sr-only">Buscar herramienta</label>
            <input id="hub-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar herramienta…" />
            {search && <button className="hub-icon" type="button" aria-label="Limpiar búsqueda" onClick={() => setSearch("")}><X size={17} aria-hidden="true" /></button>}
          </div>
          <button type="button" className="hub-icon hub-toolbar-action" aria-label="Favoritas" aria-pressed={onlyFavorites}
            title={onlyFavorites ? "Ver todas las herramientas" : "Mostrar favoritas"}
            onClick={() => setOnlyFavorites(value => !value)}>
            <Heart size={19} fill={onlyFavorites ? "currentColor" : "none"} aria-hidden="true" />
            <span>Favoritas{favoriteCount > 0 ? ` (${favoriteCount})` : ""}</span>
          </button>
          <details className="hub-options" onToggle={e => { if (!e.currentTarget.open) setConfirmReset(false); }}
            onKeyDown={e => {
              if (e.key !== "Escape" || !e.currentTarget.open) return;
              e.preventDefault();
              e.currentTarget.open = false;
              e.currentTarget.querySelector("summary")?.focus();
            }}>
            <summary className="hub-icon hub-toolbar-action" aria-label="Filtros y vista" title={category ? `Filtrando por ${category}` : "Filtros y vista"}
              data-filtered={!!category}>
              <SlidersHorizontal size={19} aria-hidden="true" /><span>Filtros</span>
            </summary>
            <div className="hub-surface hub-options-panel">
              {categories.length > 1 && <>
                <label htmlFor="hub-category">Categoría</label>
                <select id="hub-category" className="hub-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">Todas las categorías</option>
                  {categories.map(item => <option key={item}>{item}</option>)}
                </select>
              </>}
              <label htmlFor="hub-sort">Orden</label>
              <select id="hub-sort" className="hub-input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="name">Nombre (A–Z)</option><option value="plays">Más usadas</option><option value="category">Categoría</option>
              </select>
              <div className="hub-segments" role="group" aria-label="Vista">
                <button type="button" aria-pressed={preferences.view === "grid"} onClick={() => update(p => ({ ...p, view: "grid" }))}><Grid2X2 size={16} aria-hidden="true" /> Tarjetas</button>
                <button type="button" aria-pressed={preferences.view === "list"} onClick={() => update(p => ({ ...p, view: "list" }))}><List size={16} aria-hidden="true" /> Lista</button>
              </div>
              {confirmReset ? <div className="hub-reset">
                <p>¿Borrar favoritos e historial de este dispositivo?</p>
                <button type="button" onClick={() => setConfirmReset(false)}>Cancelar</button>
                <button type="button" onClick={() => {
                  update(p => ({ ...initialPreferences, view: p.view }));
                  setConfirmReset(false);
                }}>Borrar</button>
              </div> : <button type="button" className="hub-text-button" onClick={() => setConfirmReset(true)}>Restablecer actividad local</button>}
            </div>
          </details>
        </div>

        <span className="sr-only" role="status">{filtered.length} {filtered.length === 1 ? "herramienta" : "herramientas"}</span>
        {filtered.length ? <ul className="hub-tool-grid" data-view={preferences.view}>
          {filtered.map(tool => <ToolCard key={tool.id} tool={tool} favorite={favoriteIds.has(tool.id)} onFavorite={() => favorite(tool.id)} onLaunch={() => launch(tool.id)} />)}
        </ul> : <div className="hub-surface hub-empty">
          {onlyFavorites ? <Heart size={24} aria-hidden="true" /> : <Search size={24} aria-hidden="true" />}
          <h2>{query || category ? "No hay coincidencias" : onlyFavorites ? "No hay favoritas todavía" : "No tienes herramientas disponibles"}</h2>
          <p>{query || category ? "Prueba otro nombre o categoría." : onlyFavorites ? "Marca una herramienta con el corazón para encontrarla aquí." : "Las herramientas aparecerán aquí cuando tengas acceso."}</p>
          {hasFilters && <button type="button" className="hub-text-button" onClick={clearFilters}>Ver todas</button>}
        </div>}
      </section>
    </div>
  );
}

