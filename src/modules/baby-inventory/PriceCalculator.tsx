"use client";

import { ArrowRight, Calculator, Clock3, Trophy } from "lucide-react";
import { useState } from "react";
import { BabyDialog } from "./BabyDialog";
import { BabyField, BabyMetricPair, BabySelector, babyInput, babyPrimary } from "./BabyControls";
import { QuantityField } from "./QuantityControls";
import { changeQuantityUnit, defaultQuantityUnit, measureOf, priceBasis, priceUnit, quantityLabel, quantityMeasure, calculatorHistory, dateLabel, estimate, euros, productName, quickUnitPrice, today, unitCost, type Offer, type OfferAmounts, type Product, type QuantityUnit } from "./model";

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
  const product = products.find(p => p.id === productId);
  const [unit, setUnit] = useState<QuantityUnit>(() => defaultQuantityUnit(product));
  const result = quickUnitPrice(price, units, unit);
  const measure = quantityMeasure(unit);
  const compatible = !product || measureOf(product) === measure;
  const history = productId && compatible ? calculatorHistory(offers, productId) : null;
  const reference = result && productId && compatible ? estimate({ ...result.amounts, productId, date: today() }, offers) : null;

  return <BabyDialog title="Calculadora rápida" closeLabel="Cerrar calculadora" onClose={onClose} fixed
    icon={Calculator}
    footer={<button type="button" className={`${babyPrimary} w-full`}
      disabled={!result || !canRecord} onClick={() => { if (result) onRecord(result.amounts, compatible ? productId : ""); }}>
      Anotar oferta <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
    </button>}>
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <BabyField title="Precio total (€)"><input className={babyInput} inputMode="decimal" maxLength={10} value={price} onChange={event => setPrice(event.target.value)} placeholder="20,00" /></BabyField>
        <QuantityField value={units} unit={unit} onChange={setUnits} onUnitChange={next => {
          setUnits(changeQuantityUnit(units, unit, next)); setUnit(next);
          if (product && measureOf(product) !== quantityMeasure(next)) setPicked("__none__");
        }} />
      </div>
      <output aria-live="polite" className="baby-price-output block">
        <span className="block text-xs font-semibold text-muted-foreground">Precio por {priceBasis({ measure })}</span>
        <span className="flex items-baseline justify-center gap-1">
          <strong>{result ? euros(result.centsPerUnit, 4) : "—"}</strong>
          {result && <span className="text-xs font-semibold text-primary">/ {priceUnit({ measure })}</span>}
        </span>
        <span className="block text-xs tabular-nums text-muted-foreground">{result ? `${euros(result.totalCents)} ÷ ${quantityLabel(result.totalUnits, result.amounts)}` : price && units ? "Revisa importe y cantidad" : "Introduce importe y cantidad"}</span>
      </output>
      <section aria-label="Comparar con mis ofertas" className="baby-calculator-history space-y-2">
        <BabySelector label="Producto" aria-label="Producto del historial" disabled={!products.length} value={productId}
          title={product ? productName(product) : undefined} onChange={event => {
            const next = products.find(p => p.id === event.target.value);
            if (next && measureOf(next) !== measure) {
              setUnits(""); setUnit(defaultQuantityUnit(next));
            }
            setPicked(event.target.value || "__none__");
          }}>
            <option value="">{products.length ? "Sin comparar" : "Sin productos"}</option>
            {products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}
        </BabySelector>
        <HistoryPrices best={history?.best} latest={history?.latest} />
        <div className="min-h-8 content-start" aria-live="polite">
          {reference ? <HistoryComparison reference={reference} /> :
            <p className="text-[11px] text-muted-foreground">{!products.length ? "Aún no tienes precios guardados." : !productId ? "Historial opcional por producto." : !history
              ? "Sin precios anteriores de este producto." : result ? "Sin registros recientes para comparar." : "Introduce un precio para compararlo."}</p>}
        </div>
      </section>
    </div>
  </BabyDialog>;
}

function HistoryPrices({ best, latest }: { best?: Offer; latest?: Offer }) {
  return <BabyMetricPair>
    {([["Mejor precio", best, Trophy], ["Última oferta", latest, Clock3]] as const).map(([label, offer, Icon]) =>
      <div key={label} className="baby-metric">
        <dt className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><Icon size={13} className="shrink-0 text-primary" aria-hidden="true" />{label}</dt>
        <dd className="text-xs">
          <strong className="block wrap-anywhere tabular-nums">{offer ? `${euros(unitCost(offer), 4)} / ${priceUnit(offer)}` : "—"}</strong>
          {offer ? <time dateTime={offer.date || undefined} className="block text-[11px] tabular-nums text-muted-foreground">{dateLabel(offer.date)}</time> :
            <span className="invisible block text-[11px]" aria-hidden="true">Sin fecha</span>}
        </dd>
      </div>)}
  </BabyMetricPair>;
}

function HistoryComparison({reference}: {reference: NonNullable<ReturnType<typeof estimate>>}) {
  const change = reference.change;
  const lower = change !== null && change <= -1;
  const higher = change !== null && change >= 1;
  const tone = lower ? "baby-positive" : higher ? "text-foreground" : "text-muted-foreground";
  const text = change === null ? "Referencia de 0 €" : lower || higher
    ? `${Math.abs(Math.round(change)).toLocaleString("es-ES")}% ${lower ? "más barata" : "más cara"}`
    : "Precio similar";
  return <p className="flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-muted-foreground">
    <strong className={`text-xs ${tone}`}>{text}</strong>
    <span>· <span>{reference.regular ? "Precio habitual" : "Mediana guardada"}</span>: <span className="tabular-nums">{euros(reference.median, 4)}</span> ({reference.count})</span>
  </p>;
}
