"use client";

import { useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import type { Concept, JobOffer } from "./types";
import { annualMoney, asRating, compareMoney, summarizeWeights } from "./weightedComparison";
import type { ScorePair, WeightedRow } from "./weightedComparison";

const storageKey = "toolhub_job_preferences_v1";
const storageEvent = "toolhub-job-preferences";
const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const defaultCriteria = [
  { id: "flex", label: "Flexibilidad y conciliación", weight: 8 },
  { id: "career", label: "Proyección y aprendizaje", weight: 6 },
  { id: "team", label: "Equipo y responsabilidad", weight: 7 },
  { id: "stability", label: "Estabilidad y confianza", weight: 7 },
];

type PreferenceModel = {
  criteria: typeof defaultCriteria;
  weights: Record<string, number>;
  ratings: Record<string, Record<string, number>>;
};

let transient = "";
const emptySnapshot = () => "";
function snapshot() {
  try { return window.localStorage.getItem(storageKey) ?? transient; }
  catch { return transient; }
}
function subscribe(onChange: () => void) {
  function storageChange(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) onChange();
  }
  window.addEventListener("storage", storageChange);
  window.addEventListener(storageEvent, onChange);
  return () => {
    window.removeEventListener("storage", storageChange);
    window.removeEventListener(storageEvent, onChange);
  };
}
function readModel(raw: string): PreferenceModel {
  const fallback = { criteria: defaultCriteria, weights: {}, ratings: {} };
  if (!raw) return fallback;
  try {
    const model = JSON.parse(raw) as Partial<PreferenceModel>;
    return {
      criteria: Array.isArray(model.criteria) ? model.criteria : defaultCriteria,
      weights: model.weights ?? {},
      ratings: model.ratings ?? {},
    };
  } catch { return fallback; }
}
function update(change: (model: PreferenceModel) => PreferenceModel) {
  const value = JSON.stringify(change(readModel(snapshot())));
  transient = value;
  try { window.localStorage.setItem(storageKey, value); } catch { /* still usable in memory */ }
  window.dispatchEvent(new Event(storageEvent));
}
const scoreText = (score: number | null) => score === null ? "Sin puntuar" :
  new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(score) + "/100";
const inputClass = "w-full min-w-0 rounded-md border border-border bg-background px-1.5 py-1.5 text-center text-sm text-foreground";

export function WeightedComparison({ offers, concepts }: { offers: [JobOffer, JobOffer]; concepts: Concept[] }) {
  const raw = useSyncExternalStore(subscribe, snapshot, emptySnapshot);
  const model = readModel(raw);
  const [label, setLabel] = useState("");
  const money = concepts.filter((c) => c.unit === "EUR_YEAR" || c.unit === "EUR_MONTH").map((c) => {
    const amounts: ScorePair = [annualMoney(offers[0], c), annualMoney(offers[1], c)];
    return { id: "eur:" + c.id, label: c.name, weight: model.weights["eur:" + c.id] ?? c.weight,
      scores: compareMoney(amounts, c.isPositive), amounts };
  });
  const personal = model.criteria.map((c) => ({
    ...c, weight: model.weights[c.id] ?? c.weight,
    scores: offers.map((offer) => model.ratings[offer.id]?.[c.id] ?? null) as ScorePair,
  }));

  const setWeight = (id: string, value: string) => {
    const weight = asRating(value);
    if (weight !== null) update((old) => ({ ...old, weights: { ...old.weights, [id]: weight } }));
  };
  const setRating = (offerId: string, criterion: string, value: string) => {
    const rating = asRating(value);
    if (value !== "" && rating === null) return;
    update((old) => {
      const row = { ...old.ratings[offerId] };
      if (rating === null) delete row[criterion];
      else row[criterion] = rating;
      return { ...old, ratings: { ...old.ratings, [offerId]: row } };
    });
  };
  const addCriterion = (event: FormEvent) => {
    event.preventDefault();
    const name = label.trim();
    if (!name || model.criteria.some((c) => c.label.toLocaleLowerCase() === name.toLocaleLowerCase())) return;
    const criterion = { id: "custom:" + crypto.randomUUID(), label: name, weight: 5 };
    update((old) => ({ ...old, criteria: [...old.criteria, criterion] }));
    setLabel("");
  };
  const removeCriterion = (id: string) => {
    // Deactivate it rather than deleting the user's notes; it stays editable with weight 0.
    setWeight(id, "0");
  };
  const headings = offers.map((offer, i) => offer.company || "Puesto " + (i + 1));
  if (offers[0].id === offers[1].id) return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="font-bold">Mi modelo de decisión</h2>
      <p className="text-sm text-muted-foreground">Selecciona dos puestos distintos para ponderarlos.</p>
    </section>
  );

  return (
    <section aria-labelledby="job-weighted-title" className="space-y-5 rounded-2xl border border-primary/30 bg-card p-3 sm:p-5">
      <header>
        <h2 id="job-weighted-title" className="text-lg font-bold text-foreground">Mi modelo de decisión</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Dale peso de 0 a 10 a cada concepto. Con 0 lo dejas fuera. Los puntos no cambian los importes en euros.
        </p>
      </header>

      <Block title="Tangibles · dinero" headings={headings} rows={money}>
        {money.map((row) => (
          <tr key={row.id} className="border-t border-border/60 align-middle">
            <th scope="row" className="py-2 pe-1 text-left font-medium break-words">{row.label}</th>
            <WeightCell row={row} onChange={setWeight} />
            {row.amounts.map((amount, i) => (
              <td key={i} className="break-words px-1 text-right tabular-nums">{amount === null ? "Sin dato" : euro.format(amount)}</td>
            ))}
          </tr>
        ))}
      </Block>
      <p className="-mt-3 text-xs text-muted-foreground">
        Importes anuales. Si un importe es mensual, se multiplica por 12. Puedes añadir conceptos en euros en Ajustes.
        La nota económica compara cada importe con el otro puesto y aplica tus pesos; no es un salario.
      </p>

      <Block title="Intangibles · tus notas" headings={headings} rows={personal}>
        {personal.map((row) => (
          <tr key={row.id} className="border-t border-border/60 align-middle">
            <th scope="row" className="py-2 pe-1 text-left font-medium break-words">
              {row.label}
              {row.id.startsWith("custom:") && row.weight !== 0 && (
                <button type="button" className="block text-xs text-muted-foreground underline"
                  aria-label={"Desactivar " + row.label} onClick={() => removeCriterion(row.id)}>Desactivar</button>
              )}
            </th>
            <WeightCell row={row} onChange={setWeight} />
            {row.scores.map((score, i) => (
              <td key={i} className="px-1">
                <input type="number" min={0} max={10} step="any" inputMode="decimal"
                  aria-label={row.label + ", nota del puesto " + (i + 1)}
                  placeholder="—" value={score ?? ""} className={inputClass}
                  onChange={(e) => setRating(offers[i].id, row.id, e.target.value)} />
              </td>
            ))}
          </tr>
        ))}
      </Block>
      <form className="flex items-end gap-2" onSubmit={addCriterion}>
        <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">
          Nuevo intangible
          <input required maxLength={70} value={label} onChange={(e) => setLabel(e.target.value)}
            className="min-w-0 rounded-md border border-border bg-background px-2 py-2"
            placeholder="Ej. Tener equipo directo" />
        </label>
        <button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm font-bold text-primary-foreground">Añadir</button>
      </form>
      <p className="text-xs text-muted-foreground">Nota personal: 0 es muy malo y 10 es ideal. Un hueco significa sin valorar. Los pesos y notas se guardan en este navegador, no en la cuenta.</p>
    </section>
  );
}

function WeightCell({ row, onChange }: { row: WeightedRow; onChange: (id: string, value: string) => void }) {
  return <td className="px-1">
    <select aria-label={"Peso de " + row.label} value={row.weight}
      onChange={(e) => onChange(row.id, e.target.value)} className={inputClass}>
      {Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}
    </select>
  </td>;
}

function Block({ title, headings, rows, children }: { title: string; headings: string[]; rows: WeightedRow[]; children: React.ReactNode }) {
  const summary = summarizeWeights(rows);
  const coverage = summary.totalWeight ? Math.round(100 * summary.comparedWeight / summary.totalWeight) : 0;
  return (
    <div>
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <table className="mt-2 w-full table-fixed text-xs sm:text-sm" aria-label={title}>
        <thead>
          <tr>
            <th scope="col" className="w-[36%] py-2 text-left">Concepto</th>
            <th scope="col" className="w-[16%] px-1 py-2 text-center">Peso</th>
            {headings.map((name, i) => <th key={i} scope="col" className="w-[24%] break-words px-1 py-2">{name}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
        <tfoot>
          <tr className="border-t border-border bg-muted/40">
            <th scope="row" colSpan={2} className="px-1 py-2 text-left">Nota ponderada</th>
            {summary.scores.map((s, i) => <td key={i} className="break-words px-1 py-2 text-center font-bold">{scoreText(s)}</td>)}
          </tr>
        </tfoot>
      </table>
      <p className="mt-1 text-xs text-muted-foreground">
        {!summary.totalWeight ? "Sin conceptos activos." :
          coverage === 100 ? "Todos los conceptos activos comparados." :
          `Provisional: ${coverage}% del peso tiene datos en los dos puestos.`}
      </p>
    </div>
  );
}
