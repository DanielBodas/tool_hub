"use client";

import { useState, useSyncExternalStore } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Concept, ConceptGroup, JobOffer } from "./types";
import { annualMoney, asRating, combineScores, compareMoney, summarizeWeights } from "./weightedComparison";
import type { ScorePair, WeightedRow } from "./weightedComparison";

type Category = "money" | "personal" | "both";
type Criterion = {
  id: string; label: string; groupId: string; category: Category;
  moneyWeight: number; personalWeight: number; higherIsBetter: boolean;
};
type Model = {
  criteria: { id: string; label: string; weight: number }[];
  weights: Record<string, number>;
  ratings: Record<string, Record<string, number>>;
  amounts: Record<string, Record<string, number>>;
  groups: Record<string, string>;
  overrides: Record<string, Partial<Criterion>>;
  moneyShare: number;
};

const defaultCriteria = [
  { id: "flex", label: "Flexibilidad y conciliación", weight: 8 },
  { id: "career", label: "Proyección y aprendizaje", weight: 6 },
  { id: "team", label: "Equipo y responsabilidad", weight: 7 },
  { id: "stability", label: "Estabilidad y confianza", weight: 7 },
];
const defaultsGroups: Record<string, string> = {
  g_direct: "Retribución", g_benefits: "Beneficios", g_flexibility: "Conciliación", g_culture: "Carrera y equipo", other: "Otros",
};
const personalDefaultGroups: Record<string, string> = { flex: "g_flexibility", career: "g_culture", team: "g_culture", stability: "g_culture" };
const categories: { id: Category; name: string }[] = [
  { id: "money", name: "Tangible" }, { id: "personal", name: "Intangible" }, { id: "both", name: "Ambos" },
];
const key = "toolhub_job_preferences_v1";
const eventName = "toolhub-job-preferences";
const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const score = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const scoreText = (value: number | null) => value === null ? "Sin puntuar" : score.format(value) + "/100";
const control = "min-w-0 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground";
const action = "rounded-md bg-primary px-3 py-2 text-sm font-bold text-primary-foreground";
const empty = () => "";
let transient = "";

function snapshot() {
  try { return window.localStorage.getItem(key) ?? transient; }
  catch { return transient; }
}
function subscribe(change: () => void) {
  function onStorage(event: StorageEvent) { if (event.key === key || event.key === null) change(); }
  window.addEventListener("storage", onStorage);
  window.addEventListener(eventName, change);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(eventName, change);
  };
}
function read(raw: string): Model {
  const fallback: Model = { criteria: defaultCriteria, weights: {}, ratings: {}, amounts: {}, groups: {}, overrides: {}, moneyShare: 50 };
  if (!raw) return fallback;
  try {
    const saved = JSON.parse(raw) as Partial<Model>;
    return {
      criteria: Array.isArray(saved.criteria) ? saved.criteria : fallback.criteria,
      weights: saved.weights ?? {}, ratings: saved.ratings ?? {}, amounts: saved.amounts ?? {},
      groups: saved.groups ?? {}, overrides: saved.overrides ?? {},
      moneyShare: typeof saved.moneyShare === "number" && saved.moneyShare >= 0 && saved.moneyShare <= 100 ? saved.moneyShare : 50,
    };
  } catch { return fallback; }
}
function update(change: (model: Model) => Model) {
  transient = JSON.stringify(change(read(snapshot())));
  try { window.localStorage.setItem(key, transient); } catch { /* use memory in restricted browsers */ }
  window.dispatchEvent(new Event(eventName));
}
function saveOverride(id: string, field: Partial<Criterion>) {
  update((model) => ({ ...model, overrides: { ...model.overrides, [id]: { ...model.overrides[id], ...field } } }));
}
function saveEntry(kind: "ratings" | "amounts", offer: string, criterion: string, raw: string) {
  const amount = kind === "ratings" ? asRating(raw) : Number(raw);
  if (raw !== "" && (amount === null || !Number.isFinite(amount) || amount < 0)) return;
  update((model) => {
    const values = { ...model[kind][offer] };
    if (raw === "") delete values[criterion];
    else if (amount !== null) values[criterion] = amount;
    return { ...model, [kind]: { ...model[kind], [offer]: values } };
  });
}
const inMoney = (c: Criterion) => c.category !== "personal";
const inPersonal = (c: Criterion) => c.category !== "money";

export function WeightedComparison({ offers, concepts, groups }: {
  offers: [JobOffer, JobOffer]; concepts: Concept[]; groups: ConceptGroup[];
}) {
  const model = read(useSyncExternalStore(subscribe, snapshot, empty));
  const [newGroup, setNewGroup] = useState("");
  const [newConcept, setNewConcept] = useState("");
  const [chosenGroup, setChosenGroup] = useState("");
  const [chosenCategory, setChosenCategory] = useState<Category>("personal");
  const effectiveGroups = { ...defaultsGroups, ...Object.fromEntries(groups.map((g) => [g.id, g.name])), ...model.groups };
  const groupOptions = Object.entries(effectiveGroups);
  const baseConcepts = concepts.filter((c) => c.unit === "EUR_YEAR" || c.unit === "EUR_MONTH");
  const criteria: Criterion[] = [
    ...baseConcepts.map((c): Criterion => ({
      id: "eur:" + c.id, label: c.name, groupId: c.groupId || "other", category: "money",
      moneyWeight: model.weights["eur:" + c.id] ?? c.weight, personalWeight: 5, higherIsBetter: c.isPositive,
    })),
    ...model.criteria.map((c): Criterion => ({
      id: c.id, label: c.label, groupId: personalDefaultGroups[c.id] ?? "other", category: "personal",
      moneyWeight: 5, personalWeight: model.weights[c.id] ?? c.weight, higherIsBetter: true,
    })),
  ].map((c) => {
    const merged = { ...c, ...model.overrides[c.id] };
    return { ...merged, groupId: Object.hasOwn(effectiveGroups, merged.groupId) ? merged.groupId : "other" };
  });

  function original(offer: JobOffer, id: string) {
    const c = baseConcepts.find((concept) => "eur:" + concept.id === id);
    return c ? annualMoney(offer, c) : null;
  }
  const mrows = criteria.filter(inMoney).map((c) => {
    const values: ScorePair = offers.map((offer) => model.amounts[offer.id]?.[c.id] ?? original(offer, c.id)) as ScorePair;
    return { ...c, weight: c.moneyWeight, scores: compareMoney(values, c.higherIsBetter) };
  });
  const prows = criteria.filter(inPersonal).map((c) => ({
    ...c, weight: c.personalWeight,
    scores: offers.map((offer) => model.ratings[offer.id]?.[c.id] ?? null) as ScorePair,
  }));
  const money = summarizeWeights(mrows);
  const personal = summarizeWeights(prows);
  const final = combineScores(money, personal, model.moneyShare);
  const headings = offers.map((offer, i) => offer.company || "Puesto " + (i + 1));
  const same = offers[0].id === offers[1].id;
  function addGroup(e: FormEvent) {
    e.preventDefault();
    const label = newGroup.trim();
    if (!label || groupOptions.some(([, name]) => name.toLocaleLowerCase() === label.toLocaleLowerCase())) return;
    const id = "group:" + crypto.randomUUID();
    update((old) => ({ ...old, groups: { ...old.groups, [id]: label } }));
    setChosenGroup(id);
    setNewGroup("");
  }
  function addConcept(e: FormEvent) {
    e.preventDefault();
    const label = newConcept.trim();
    if (!label) return;
    const id = "custom:" + crypto.randomUUID();
    update((old) => ({
      ...old, criteria: [...old.criteria, { id, label, weight: 5 }],
      overrides: { ...old.overrides, [id]: { category: chosenCategory, groupId: chosenGroup || "other" } },
    }));
    setNewConcept("");
  }

  return (
    <section aria-labelledby="job-weighted-title" className="space-y-5 rounded-2xl border border-primary/30 bg-card p-3 sm:p-5">
      <header>
        <h2 id="job-weighted-title" className="text-xl font-bold text-foreground">Mi modelo de decisión</h2>
        <p className="mt-1 text-xs text-muted-foreground">Agrupa tus criterios y decide cuánto cuentan. Puedes valorar los euros y tu experiencia por separado dentro de un mismo concepto.</p>
      </header>

      <section aria-labelledby="job-final-title" className="rounded-xl border border-primary/25 bg-primary/5 p-3">
        <h3 id="job-final-title" className="text-base font-bold">Nota final</h3>
        <label className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span>Peso de tangibles (%)</span>
          <select aria-label="Peso de tangibles (%)" value={model.moneyShare} className={control + " max-w-24"}
            onChange={(e) => { const moneyShare = Number(e.target.value); update((old) => ({ ...old, moneyShare })); }}>
            {Array.from({ length: 101 }, (_, v) => <option key={v} value={v}>{v}%</option>)}
          </select>
          <span className="font-semibold">{100 - model.moneyShare}% intangibles</span>
        </label>
        {same ? <p className="mt-3 text-sm">Selecciona dos puestos distintos para compararlos.</p> : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {headings.map((label, i) => (
                <div key={i} className="min-w-0 rounded-lg bg-card p-2 text-center">
                  <div className="break-words text-xs font-semibold">{label}</div>
                  <div className="mt-1 font-bold tabular-nums text-primary sm:text-lg">{scoreText(final.values[i])}</div>
                  <div className="mt-1 text-[11px] text-muted-foreground">€ {scoreText(money.scores[i])} · Personal {scoreText(personal.scores[i])}</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {final.values[0] === null ? "Falta al menos un criterio valorado en ambos puestos en cada categoría que tenga peso." :
               final.provisional ? `Nota provisional: ${final.coverage}% del peso total está cubierto por datos de ambos puestos.` :
               "Nota completa: todos los criterios con peso tienen datos de ambos puestos."}
            </p>
          </>
        )}
      </section>

      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer font-bold">Configurar grupos y conceptos</summary>
        <div className="mt-3 space-y-4">
          <form onSubmit={addGroup} className="flex items-end gap-2">
            <label className="grid min-w-0 flex-1 gap-1 text-xs font-semibold">Nuevo grupo
              <input className={control} required maxLength={70} value={newGroup} onChange={(e) => setNewGroup(e.target.value)} />
            </label>
            <button type="submit" className={action}>Añadir grupo</button>
          </form>
          <details>
            <summary className="cursor-pointer text-sm font-semibold">Renombrar grupos</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {groupOptions.map(([id, name]) => (
                <label key={id} className="grid min-w-0 gap-1 text-xs">
                  Nombre del grupo
                  <input aria-label={"Nombre del grupo: " + name} key={id + name}
                    defaultValue={name} maxLength={70} className={control}
                    onBlur={(e) => {
                      const label = e.target.value.trim();
                      if (label && label !== name) update((old) => ({ ...old, groups: { ...old.groups, [id]: label } }));
                      else e.target.value = name;
                    }} />
                </label>
              ))}
            </div>
          </details>
          <form onSubmit={addConcept} className="grid gap-2 rounded-lg bg-muted/40 p-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-xs font-semibold sm:col-span-2">Nuevo concepto
              <input className={control} required maxLength={80} value={newConcept} onChange={(e) => setNewConcept(e.target.value)} placeholder="Ej. Teletrabajo" />
            </label>
            <label className="grid gap-1 text-xs">Grupo del nuevo concepto
              <select value={chosenGroup || "other"} className={control} onChange={(e) => setChosenGroup(e.target.value)}>
                {groupOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs">Categoría del nuevo concepto
              <select value={chosenCategory} className={control} onChange={(e) => setChosenCategory(e.target.value as Category)}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <button type="submit" className={action + " sm:col-span-2"}>Añadir concepto</button>
          </form>

          <p className="text-xs text-muted-foreground">Peso de 0 a 10 por categoría. 0 deja fuera ese criterio. Para un gasto, marca que menos euros es mejor.</p>
          {groupOptions.filter(([id]) => criteria.some((c) => c.groupId === id)).map(([id, name]) => (
            <details key={id} className="rounded-lg border border-border px-3 py-2">
              <summary className="cursor-pointer font-semibold">{name}</summary>
              <div className="mt-2 space-y-3">
                {criteria.filter((c) => c.groupId === id).map((c) => (
                  <ConceptEditor key={c.id} criterion={c} groupOptions={groupOptions} />
                ))}
              </div>
            </details>
          ))}
        </div>
      </details>

      {!same && (
        <>
          <ScoreTable title="Tangibles · euros al año" headings={headings} groups={groupOptions} rows={mrows}>
            {(row, i) => {
              const amount = model.amounts[offers[i].id]?.[row.id];
              const inherited = original(offers[i], row.id);
              return <input type="number" min={0} step="any" inputMode="decimal" className={control}
                aria-label={row.label + ", euros del puesto " + (i + 1)}
                placeholder={inherited === null ? "Sin dato" : euro.format(inherited)}
                value={amount ?? ""} onChange={(e) => saveEntry("amounts", offers[i].id, row.id, e.target.value)} />;
            }}
          </ScoreTable>
          <p className="-mt-3 text-xs text-muted-foreground">Los importes heredados aparecen en gris. Si escribes otro, solo se aplica a este modelo. Los puntos económicos se comparan por concepto; el total no se añade al salario.</p>
          <ScoreTable title="Intangibles · tus notas" headings={headings} groups={groupOptions} rows={prows}>
            {(row, i) => <input type="number" min={0} max={10} step="any" inputMode="decimal" className={control}
              aria-label={row.label + ", nota del puesto " + (i + 1)}
              placeholder="Sin dato" value={row.scores[i] ?? ""}
              onChange={(e) => saveEntry("ratings", offers[i].id, row.id, e.target.value)} />}
          </ScoreTable>
          <p className="text-xs text-muted-foreground">Nota personal: 0 es muy malo, 10 es ideal. Un hueco no cuenta como cero. El modelo se guarda en este navegador.</p>
        </>
      )}
    </section>
  );
}

function ConceptEditor({ criterion: c, groupOptions }: { criterion: Criterion; groupOptions: [string, string][] }) {
  return (
    <fieldset className="grid min-w-0 gap-2 border-t border-border pt-2 sm:grid-cols-2">
      <legend className="max-w-full break-words text-sm font-bold">{c.label}</legend>
      <label className="grid gap-1 text-xs sm:col-span-2">Nombre del concepto
        <input aria-label={"Nombre de " + c.label} key={c.label} className={control} defaultValue={c.label} maxLength={80}
          onBlur={(e) => {
            const label = e.target.value.trim();
            if (label && label !== c.label) saveOverride(c.id, { label });
            else e.target.value = c.label;
          }} />
      </label>
      <label className="grid gap-1 text-xs">Grupo
        <select aria-label={"Grupo de " + c.label} value={c.groupId} className={control} onChange={(e) => saveOverride(c.id, { groupId: e.target.value })}>
          {groupOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs">Categoría
        <select aria-label={"Categoría de " + c.label} value={c.category} className={control}
          onChange={(e) => saveOverride(c.id, { category: e.target.value as Category })}>
          {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
        </select>
      </label>
      {inMoney(c) && (
        <>
          <WeightInput label={"Peso tangible de " + c.label} text="Peso tangible" value={c.moneyWeight} change={(moneyWeight) => saveOverride(c.id, { moneyWeight })} />
          <label className="grid gap-1 text-xs">Preferencia en euros
            <select aria-label={"Preferencia en euros de " + c.label} value={c.higherIsBetter ? "higher" : "lower"} className={control}
              onChange={(e) => saveOverride(c.id, { higherIsBetter: e.target.value === "higher" })}>
              <option value="higher">Más es mejor</option><option value="lower">Menos es mejor</option>
            </select>
          </label>
        </>
      )}
      {inPersonal(c) && <WeightInput label={"Peso intangible de " + c.label} text="Peso intangible" value={c.personalWeight} change={(personalWeight) => saveOverride(c.id, { personalWeight })} />}
    </fieldset>
  );
}

function WeightInput({ label, text, value, change }: { label: string; text: string; value: number; change: (v: number) => void }) {
  return <label className="grid gap-1 text-xs">{text}
    <select aria-label={label} value={value} className={control} onChange={(e) => change(Number(e.target.value))}>
      {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}
    </select>
  </label>;
}

function ScoreTable<T extends WeightedRow & Criterion>({ title, headings, groups, rows, children }: {
  title: string; headings: string[]; groups: [string, string][]; rows: T[]; children: (row: T, index: number) => ReactNode;
}) {
  return (
    <div>
      <h3 className="text-sm font-bold">{title}</h3>
      {!rows.length ? <p className="mt-1 text-xs text-muted-foreground">No hay conceptos en esta categoría.</p> :
        <table className="mt-2 w-full table-fixed text-xs sm:text-sm" aria-label={title}>
          <thead><tr>
            <th scope="col" className="w-[36%] py-2 text-left">Concepto</th>
            <th scope="col" className="w-[12%] py-2 text-center">Peso</th>
            {headings.map((name, i) => <th scope="col" key={i} className="w-[26%] break-words px-1 py-2">{name}</th>)}
          </tr></thead>
          {groups.filter(([id]) => rows.some((r) => r.groupId === id)).map(([id, name]) => (
            <tbody key={id}>
              <tr className="bg-muted/40"><th scope="rowgroup" colSpan={4} className="px-1 py-2 text-left">{name}</th></tr>
              {rows.filter((row) => row.groupId === id).map((row) => (
                <tr key={row.id} className="border-t border-border/50">
                  <th scope="row" className="break-words py-2 pe-1 text-left font-medium">{row.label}</th>
                  <td className="text-center tabular-nums">{row.weight}</td>
                  {[0, 1].map((i) => <td className="px-1 py-1" key={i}>{children(row, i)}</td>)}
                </tr>
              ))}
            </tbody>
          ))}
        </table>}
    </div>
  );
}
