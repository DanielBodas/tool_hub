"use client";

import { ArrowRight, Calculator, Clock3, Trophy } from "lucide-react";
import { useState } from "react";
import { BabyDialog } from "./BabyDialog";
import { calculatorHistory, dateLabel, estimate, euros, productName, quickUnitPrice, today, unitCost, type Offer, type OfferAmounts, type Product } from "./model";

const input = "mt-1 min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base tabular-nums text-foreground";
const label = "block min-w-0 text-sm font-semibold text-foreground";

type Props = {
  onClose: () => void;
  onRecord: (amounts: OfferAmounts, productId: string) => void;
  canRecord: boolean;
  products: Product[];
  initialProductId?: string;
  offers: Offer[];
};

export function PriceCalculator({ onClose, onRecord, canRecord, products, offers, initialProductId }: Props) {
  const [price, setPrice] = useState("");
  const [units, setUnits] = useState("");
  const [picked, setPicked] = useState(initialProductId ?? "");
  const productId = picked === "__none__" ? "" : products.some(p => p.id === picked) ? picked : products.length === 1 ? products[0].id : "";
  const result = quickUnitPrice(price, units);
  const history = productId ? calculatorHistory(offers, productId) : null;
  const reference = result && productId ? estimate({ ...result.amounts, productId, date: today() }, offers) : null;

  return <BabyDialog title="Calculadora rápida" closeLabel="Cerrar calculadora" onClose={onClose} fixed
    icon={<span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Calculator size={17} aria-hidden="true" /></span>}
    footer={<button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-2 text-sm font-bold text-primary-foreground disabled:opacity-45"
      disabled={!result || !canRecord} onClick={() => { if (result) onRecord(result.amounts, productId); }}>
      Anotar oferta <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
    </button>}>
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>Precio total (€)<input className={input} inputMode="decimal" maxLength={10} value={price} onChange={event => setPrice(event.target.value)} placeholder="20,00" /></label>
        <label className={label}>Unidades totales<input className={input} inputMode="numeric" maxLength={5} value={units} onChange={event => setUnits(event.target.value)} placeholder="100" /></label>
      </div>
      <output aria-live="polite" className="baby-price-output block">
        <span className="block text-xs font-semibold text-muted-foreground">Precio por unidad</span>
        <span className="flex items-baseline justify-center gap-1">
          <strong>{result ? euros(result.centsPerUnit, 4) : "—"}</strong>
          {result && <span className="text-xs font-semibold text-primary">/ ud.</span>}
        </span>
        <span className="block text-xs tabular-nums text-muted-foreground">{result ? `${euros(result.totalCents)} ÷ ${result.totalUnits} ud.` : price && units ? "Revisa importe y unidades" : "Introduce importe y unidades"}</span>
      </output>
      <section aria-label="Comparar con mis ofertas" className="space-y-2">
        <label className="flex min-w-0 items-center gap-2 text-xs font-semibold text-muted-foreground">
          <span className="shrink-0">Comparar con</span>
          <select className="min-h-11 min-w-0 flex-1 truncate rounded-xl border border-border bg-background px-2 text-base text-foreground"
            disabled={!products.length} value={productId} onChange={event => setPicked(event.target.value || "__none__")}>
            <option value="">{products.length ? "Elige producto" : "Sin productos"}</option>
            {products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}
          </select>
        </label>
        <HistoryPrices best={history?.best} latest={history?.latest} />
        <div className="min-h-8 content-start" aria-live="polite">
          {reference ? <HistoryComparison reference={reference} /> :
            <p className="text-[11px] text-muted-foreground">{!products.length ? "Aún no tienes precios guardados." : !productId ? "Elige un producto para ver sus precios guardados." : !history
              ? "Sin precios anteriores de este producto." : result ? "Sin registros recientes para comparar." : "Introduce un precio para compararlo."}</p>}
        </div>
      </section>
    </div>
  </BabyDialog>;
}

function HistoryPrices({ best, latest }: { best?: Offer; latest?: Offer }) {
  return <dl className="grid grid-cols-2 divide-x divide-border baby-panel bg-background">
    {([["Mejor precio", best, Trophy], ["Última oferta", latest, Clock3]] as const).map(([label, offer, Icon]) =>
      <div key={label} className="min-w-0 px-2.5 py-1.5">
        <dt className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><Icon size={13} className="shrink-0 text-primary" aria-hidden="true" />{label}</dt>
        <dd className="text-xs">
          <strong className="block wrap-anywhere tabular-nums">{offer ? `${euros(unitCost(offer), 4)} / ud.` : "—"}</strong>
          {offer ? <time dateTime={offer.date || undefined} className="block text-[11px] tabular-nums text-muted-foreground">{dateLabel(offer.date)}</time> :
            <span className="invisible block text-[11px]" aria-hidden="true">Sin fecha</span>}
        </dd>
      </div>)}
  </dl>;
}

function HistoryComparison({reference}: {reference: NonNullable<ReturnType<typeof estimate>>}) {
  const change = reference.change;
  const lower = change !== null && change <= -1;
  const higher = change !== null && change >= 1;
  const tone = lower ? "text-emerald-700 dark:text-emerald-300" : higher ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground";
  const text = change === null ? "Referencia de 0 €" : lower || higher
    ? `${Math.abs(Math.round(change)).toLocaleString("es-ES")}% ${lower ? "más barata" : "más cara"}`
    : "Precio similar";
  return <p className="flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-muted-foreground">
    <strong className={`text-xs ${tone}`}>{text}</strong>
    <span>· <span>{reference.regular ? "Precio habitual" : "Mediana guardada"}</span>: <span className="tabular-nums">{euros(reference.median, 4)}</span> ({reference.count})</span>
  </p>;
}
