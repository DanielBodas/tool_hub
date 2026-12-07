import type { JobOffer } from "./types";
import { getDecisionMetrics } from "./decisionMetrics";

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const euros = new Intl.NumberFormat("es-ES", {
  style: "currency", currency: "EUR", maximumFractionDigits: 0,
});
const display = (value: number | null, kind: "eur" | "num" = "num", suffix = "") =>
  value === null ? "Sin dato" : (kind === "eur" ? euros : number).format(value) + suffix;

export function DecisionSummary({ offers }: { offers: [JobOffer, JobOffer] }) {
  const data = offers.map(getDecisionMetrics);
  const [a, b] = data;
  const fixedDelta = a.fixed === null || b.fixed === null ? null : b.fixed - a.fixed;
  const sections = [
    {
      name: "Dinero bruto",
      rows: [
        { label: "Fijo anual", values: data.map((d) => display(d.fixed, "eur")) },
        { label: "Variable estimado", values: data.map((d) => display(d.bonus, "eur")) },
        { label: "Fijo + variable", values: data.map((d) => display(d.cashTotal, "eur")) },
        { label: "Fijo por hora trabajada", values: data.map((d) => display(d.fixedPerHour, "num", " €/h")) },
      ],
    },
    {
      name: "Jornada y flexibilidad",
      rows: [
        { label: "Trabajo al año", values: data.map((d) => display(d.annualHours, "num", " h")) },
        { label: "Días trabajados al año", values: data.map((d) => display(d.annualDays, "num", " d")) },
        { label: "Vacaciones al año", values: data.map((d) => display(d.vacation, "num", " d")) },
        { label: "Teletrabajo por semana", values: data.map((d) => display(d.remote, "num", " d")) },
        { label: "Trayectos al año", values: data.map((d) => display(d.commuteHours, "num", d.commuteUsesDefaultDays ? " h*" : " h")) },
      ],
    },
  ];

  return (
    <section aria-labelledby="job-decision-title" className="rounded-2xl border border-primary/30 bg-card p-3 sm:p-5">
      <h2 id="job-decision-title" className="text-base font-bold text-foreground">Lo que cambia de verdad</h2>
      <p className="mt-1 text-xs text-muted-foreground">Dinero y tiempo, sin convertir la flexibilidad en salario.</p>
      {fixedDelta !== null && (
        <p className="mt-3 rounded-lg bg-primary/10 px-3 py-2 text-sm font-semibold text-foreground">
          {fixedDelta === 0 ? "Las dos ofertas tienen el mismo fijo." :
            `${offers[1].company || "Puesto 2"}: ${euros.format(Math.abs(fixedDelta))} ${fixedDelta > 0 ? "más" : "menos"} de fijo al año.`}
        </p>
      )}
      <table className="mt-2 w-full table-fixed text-xs sm:text-sm">
        <thead>
          <tr>
            <th scope="col" className="w-[44%] py-2 text-left"><span className="sr-only">Criterio</span></th>
            {offers.map((offer, i) => <th key={i} scope="col" className="break-words px-1 py-2 text-right">{offer.company || `Puesto ${i + 1}`}</th>)}
          </tr>
        </thead>
        <tbody>
          {sections.map((section) => (
            <SectionRows key={section.name} {...section} />
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted-foreground">
        El variable no está garantizado. Los beneficios y los gastos no se suman al salario.
        {data.some((d) => d.commuteUsesDefaultDays) && " * Trayectos estimados sobre 220 días laborables si no indicas otros."}
      </p>
    </section>
  );
}

function SectionRows({ name, rows }: { name: string; rows: { label: string; values: string[] }[] }) {
  return (
    <>
      <tr className="border-t border-border bg-muted/40">
        <th colSpan={3} className="px-1 py-2 text-left font-semibold">{name}</th>
      </tr>
      {rows.map((row) => (
        <tr key={row.label} className="border-b border-border/60">
          <th scope="row" className="py-2 pe-1 text-left font-medium">{row.label}</th>
          {row.values.map((value, i) => (
            <td key={i} className="break-words px-1 py-2 text-right tabular-nums">{value}</td>
          ))}
        </tr>
      ))}
    </>
  );
}
