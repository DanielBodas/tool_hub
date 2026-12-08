"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, BarChart3, Calculator, Check, ChevronDown, ExternalLink, History, Layers, Minus, Package, Plus, Store, Tag, Truck } from "lucide-react";
import { activity, dateLabel, emptyInventory, estimate, euros, productName, today, total, unitCost, units, type Inventory, type Offer, type OfferAmounts, type Product } from "./model";

import { PriceCalculator } from "./PriceCalculator";
import { FormSection, InventoryEmpty, PriceBars, StockStatus, SummaryStrip } from "./InventoryVisuals";

const endpoint = "/api/baby-inventory";
const field = "min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50";
const surface = "rounded-2xl border border-border bg-card";
const label = "flex min-w-0 flex-col justify-end gap-1 text-sm font-semibold";
const fixedCategories = ["Pañales", "Toallitas"];

type Editor = { kind: "product"; item?: Product; nextOffer?: OfferAmounts } | { kind: "offer"; item?: Offer; productId?: string; amounts?: OfferAmounts } | { kind: "purchase"; item: Offer };
function Field({ title, children }: { title: string; children: ReactNode }) { return <label className={label}><span>{title}</span>{children}</label>; }
const asText = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const asNumber = (data: FormData, key: string) => Number(asText(data, key).replace(",", "."));
const cents = (data: FormData, key: string) => Math.round(asNumber(data, key) * 100);
const number = (name: string, value: number | undefined, min: number, max: number, required = false) =>
  <input className={field} name={name} type="number" inputMode="numeric" min={min} max={max} step="1" defaultValue={value} required={required} />;
const money = (name: string, value?: number, required = false) =>
  <input className={field} name={name} type="text" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="0,00" defaultValue={value === undefined ? undefined : String(value / 100).replace(".", ",")} required={required} />;

export function BabyInventoryModule() {
  const [inventory, setInventory] = useState<Inventory>(emptyInventory);
  const [loading, setLoading] = useState(true);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<"stock" | "offers">("stock");
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const calculatorButton = useRef<HTMLButtonElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [filter, setFilter] = useState("");
  const [cheapest, setCheapest] = useState(false);
  const [stockFilter, setStockFilter] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState("");
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal, cache: "no-store" }).then(async r => {
      if (!r.ok) throw Error();
      const data: Inventory = await r.json();
      setInventory(data);
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true); }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [loadVersion]);
  useEffect(() => { if (editor) heading.current?.focus(); }, [editor]);

  function open(next: Editor) {
    setError(""); setNotice(""); setEditor(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function save(next: Inventory, message: string, nextTab?: "stock" | "offers", followup?: Editor) {
    if (lock.current) return;
    lock.current = true; setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo guardar.");
      setInventory(result); setNotice(message); setEditor(followup ?? null); setAdjusting("");
      if (nextTab) setTab(nextTab);
      if (editor) requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "No se pudo conectar. Inténtalo otra vez.");
    } finally { lock.current = false; setSaving(false); }
  }
  function changeStock(product: Product, change: number) {
    const next = product.stock + change;
    if (!Number.isInteger(next) || next < 0 || next > 1000000) { setError("Esa cantidad dejaría el inventario fuera de rango."); return; }
    void save({ ...inventory, products: inventory.products.map(p => p.id === product.id ? { ...p, stock: next } : p) }, "Cantidad actualizada.");
  }

  const categories = [...new Set([...fixedCategories, ...inventory.products.map(p => p.category)])];
  const low = inventory.products.filter(p => p.stock <= p.minimum).length;
  const productById = new Map(inventory.products.map(p => [p.id, p]));
  const offers = inventory.offers.slice().reverse().filter(o => !filter || o.productId === filter)
    .sort((a, b) => (filter && cheapest ? unitCost(a) - unitCost(b) : 0) || b.date.localeCompare(a.date));
  const live = offers.filter(o => !o.regular && activity(o) === "Vigente").length;
  const stockCount = inventory.products.reduce((count, p) => count + p.stock, 0);
  const knownProducts = new Set(offers.map(o => o.productId)).size;
  const closeCalculator = () => {
    setCalculatorOpen(false);
    requestAnimationFrame(() => calculatorButton.current?.focus({ preventScroll: true }));
  };

  return <section className="mx-auto w-full min-w-0 max-w-3xl space-y-3 pb-8 sm:space-y-4" aria-busy={saving || loading}>
    {!editor && <>
      <div className="flex items-center justify-between gap-2 px-1 pt-2">
        <h1 className="min-w-0 text-xl font-black tracking-tight sm:text-2xl">Compras de bebé</h1>
        <button ref={calculatorButton} className={`${secondary} shrink-0 border-primary/25 bg-primary/5 text-primary`} type="button" onClick={() => setCalculatorOpen(true)} aria-haspopup="dialog" aria-label="Calculadora de precio unitario">
          <Calculator size={17} aria-hidden="true" />Calcular
        </button>
      </div>
      <nav className="grid grid-cols-2 gap-1 border-b border-border" aria-label="Compras de bebé">
        {([["stock", Package, "Inventario"], ["offers", Tag, "Ofertas"]] as const).map(([id, Icon, text]) =>
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setError(""); setNotice(""); }}
            className={`flex min-h-11 items-center justify-center gap-2 border-b-2 px-2 text-sm font-bold ${tab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>
            <Icon size={17} aria-hidden="true" />{text}
          </button>)}
      </nav>
      {calculatorOpen && <PriceCalculator canRecord={!loading && !loadFailed && !saving} onClose={closeCalculator} onRecord={amounts => {
        setCalculatorOpen(false);
        if (inventory.products.length) open({ kind: "offer", amounts, productId: filter || undefined });
        else open({ kind: "product", nextOffer: amounts });
      }} />}
    </>}
    {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="flex items-center gap-2 rounded-xl bg-primary/5 px-3 py-2 text-sm"><Check size={16} aria-hidden="true" />{notice}</p>}
    {loading ? <p role="status" className="p-3 text-sm text-muted-foreground">Cargando tus datos…</p> : loadFailed ? <div className={`${surface} space-y-3 p-4`}>
      <p role="alert">No se pudo cargar el inventario.</p><button className={secondary} onClick={() => { setLoading(true); setLoadFailed(false); setLoadVersion(v => v + 1); }}>Reintentar</button>
    </div> : editor ? <>
      <div className="flex items-center gap-2">
        <button type="button" className={secondary} aria-label="Volver sin guardar" disabled={saving} onClick={() => { setEditor(null); setError(""); }}><ArrowLeft size={18} aria-hidden="true" /></button>
        <h1 ref={heading} tabIndex={-1} className="text-xl font-bold">
          {editor.kind === "product" ? editor.item ? "Editar producto" : "Nuevo producto" : editor.kind === "purchase" ? "Añadir compra al inventario" : editor.item ? "Editar precio" : "Anotar precio"}
        </h1>
      </div>
      {editor.kind === "product" && editor.nextOffer && <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm">Primero crea el producto. Las cantidades y el precio seguirán rellenos en la oferta.</div>}
      {editor.kind === "product" && <ProductForm item={editor.item} categories={categories} saving={saving} onSave={product => {
        if (inventory.products.some(p => p.id !== product.id && [p.category, p.name, p.size].join("|").toLowerCase() === [product.category, product.name, product.size].join("|").toLowerCase())) {
          setError("Ya tienes ese producto con esa talla o variante."); return;
        }
        const products = editor.item ? inventory.products.map(p => p.id === product.id ? product : p) : [...inventory.products, product];
        const fromOffers = tab === "offers" && !editor.item;
        if (fromOffers) setFilter("");
        void save({ ...inventory, products }, "Producto guardado.", editor.nextOffer || fromOffers ? "offers" : "stock",
          editor.nextOffer ? { kind: "offer", productId: product.id, amounts: editor.nextOffer } : undefined);
      }} />}
      {editor.kind === "offer" && <OfferForm item={editor.item} amounts={editor.amounts} productId={editor.productId} products={inventory.products} offers={inventory.offers} saving={saving} onSave={offer => {
        const offers = editor.item ? inventory.offers.map(o => o.id === offer.id ? offer : o) : [...inventory.offers, offer];
        if (filter && filter !== offer.productId) setFilter("");
        void save({ ...inventory, offers }, "Precio guardado en el historial.", "offers");
      }} />}
      {editor.kind === "purchase" && <form className={`${surface} space-y-3 p-4`} onSubmit={event => {
        event.preventDefault();
        const count = asNumber(new FormData(event.currentTarget), "purchased");
        const item = editor.item;
        const product = productById.get(item.productId);
        if (!product || item.bought || !Number.isInteger(count) || count < 1 || count + product.stock > 1000000) {
          setError("Comprueba las unidades recibidas."); return;
        }
        void save({ ...inventory, products: inventory.products.map(p => p.id === product.id ? { ...p, stock: p.stock + count } : p),
          offers: inventory.offers.map(o => o.id === item.id ? { ...o, bought: true } : o) }, "Compra sumada al inventario.", "offers");
      }}>
        <div className="rounded-xl bg-primary/5 p-3"><p className="font-bold">{productName(productById.get(editor.item.productId)!)}</p><p className="text-sm text-muted-foreground">{editor.item.shop} · {units(editor.item)} ud. en la oferta</p></div>
        <Field title="Unidades que han llegado">{number("purchased", units(editor.item), 1, 1000000, true)}</Field>
        <p className="text-sm text-muted-foreground">Puedes ajustar la cantidad si no compraste todos los paquetes.</p>
        <button className={`${primary} w-full sm:w-auto`} disabled={saving}>{saving ? "Guardando…" : "Sumar al inventario"}</button>
      </form>}
    </> : tab === "stock" ? <>
      <SummaryStrip entries={[
        { icon: Package, label: "Productos", value: inventory.products.length },
        { icon: Layers, label: "Unidades", value: stockCount },
        { icon: AlertCircle, label: "Por reponer", value: low, alert: low > 0 },
      ]} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">En casa</h2>
        <button className={primary} onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Producto</button>
      </div>
      {!!inventory.products.length && <div className="flex flex-wrap gap-1.5" aria-label="Filtrar inventario">
        {["", ...categories.filter(c => inventory.products.some(p => p.category === c))].map(c => <button key={c} aria-pressed={stockFilter === c}
          className={`min-h-10 rounded-full border px-3 text-sm font-semibold ${stockFilter === c ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}
          onClick={() => setStockFilter(c)}>{c || "Todo"}</button>)}
      </div>}
      {!inventory.products.length && <InventoryEmpty>Añade pañales por talla, toallitas o cualquier otro producto.</InventoryEmpty>}
      {categories.filter(c => !stockFilter || c === stockFilter).map(category => {
        const products = inventory.products.filter(p => p.category === category);
        return products.length > 0 && <div key={category} className="space-y-2">
          <h3 className="text-sm font-bold text-muted-foreground">{category}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
          {products.map(p => <article key={p.id} className={`${surface} min-w-0 p-3`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Package size={17} aria-hidden="true" /></span>
                <h4 className="min-w-0 break-words font-bold leading-tight">{productName(p)}</h4>
              </div>
              <p className="shrink-0 rounded-xl bg-muted/55 px-2.5 py-1 text-right"><strong className="block text-xl leading-6 tabular-nums">{p.stock}</strong><span className="text-xs text-muted-foreground">unidades</span></p>
            </div>
            <div className="mt-2"><StockStatus stock={p.stock} minimum={p.minimum} /></div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
              <div className="inline-flex shrink-0 items-center rounded-xl border border-border bg-muted/35" role="group" aria-label="Ajuste rápido">
                <button className="flex min-h-11 items-center gap-0.5 px-2.5 text-sm font-bold disabled:opacity-40" disabled={saving || !p.stock} onClick={() => changeStock(p, -1)} aria-label={`Restar una unidad: ${productName(p)}`}><Minus size={13} aria-hidden="true" />1</button>
                <button className="flex min-h-11 items-center gap-0.5 border-l border-border px-2.5 text-sm font-bold text-primary disabled:opacity-40" disabled={saving} onClick={() => changeStock(p, 1)} aria-label={`Sumar una unidad: ${productName(p)}`}><Plus size={13} aria-hidden="true" />1</button>
              </div>
              <button className={secondary} onClick={() => setAdjusting(adjusting === p.id ? "" : p.id)} aria-expanded={adjusting === p.id}>Ajustar</button>
              <button className={`${secondary} text-primary`} onClick={() => open({ kind: "offer", productId: p.id })}><Tag size={15} aria-hidden="true" />Precio</button>
            </div>
            {adjusting === p.id && <form className="mt-3 space-y-2 rounded-xl bg-muted/50 p-3" onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              changeStock(p, asNumber(data, "quantity"));
            }}>
              <Field title="Unidades a sumar o restar">{number("quantity", undefined, 1, 1000000, true)}</Field>
              <div className="flex flex-wrap gap-2">
                <button className={secondary} disabled={saving}>Sumar</button>
                <button className={secondary} type="button" disabled={saving || !p.stock} onClick={e => {
                  const form = e.currentTarget.form;
                  if (form?.reportValidity()) changeStock(p, -asNumber(new FormData(form), "quantity"));
                }}>Restar</button>
                <button className={secondary} type="button" onClick={() => open({ kind: "product", item: p })}>Editar producto</button>
              </div>
            </form>}
          </article>)}
          </div>
        </div>;
      })}
    </> : <>
      <SummaryStrip entries={[
        { icon: BarChart3, label: "Precios", value: offers.length },
        { icon: Tag, label: "Vigentes", value: live },
        { icon: Package, label: "Productos", value: knownProducts },
      ]} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Historial de precios</h2>
        <button className={primary} onClick={() => open(inventory.products.length ? { kind: "offer", productId: filter || undefined } : { kind: "product" })}><Plus size={16} aria-hidden="true" />{inventory.products.length ? "Anotar precio" : "Producto"}</button>
      </div>
      {!!inventory.products.length && <Field title="Ver precios de"><select className={field} value={filter} onChange={event => setFilter(event.target.value)}><option value="">Todos los productos</option>
        {inventory.products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}</select></Field>}
      {filter && offers.length > 1 && <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-2 py-1">
        <p className="text-sm text-muted-foreground">{offers.length} precios del mismo producto</p>
        <button className={secondary} aria-pressed={cheapest} onClick={() => setCheapest(value => !value)}>{cheapest ? "Ver por fecha" : "Ver más baratos"}</button>
      </div>}
      {!offers.length && <InventoryEmpty offer>Anota un precio normal y compáralo con la próxima oferta.</InventoryEmpty>}
      {offers.map(offer => <OfferCard key={offer.id} offer={offer} product={productById.get(offer.productId)!} offers={inventory.offers}
        onEdit={() => open({ kind: "offer", item: offer })} onPurchase={() => open({ kind: "purchase", item: offer })} />)}
    </>}
  </section>;
}

function ProductForm({ item, categories, saving, onSave }: { item?: Product; categories: string[]; saving: boolean; onSave: (p: Product) => void }) {
  const [category, setCategory] = useState(item?.category || fixedCategories[0]);
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({ id: item?.id || crypto.randomUUID(), category: category || asText(data, "newCategory"), name: asText(data, "name"), size: asText(data, "size"), stock: asNumber(data, "stock"), minimum: asNumber(data, "minimum") });
  }}>
    <FormSection icon={Package} title="Ficha del producto">
    <Field title="Categoría"><select className={field} value={category} onChange={e => setCategory(e.target.value)}>
      {categories.map(c => <option key={c}>{c}</option>)}<option value="">+ Nueva categoría</option></select></Field>
    {!category && <Field title="Nombre de la categoría"><input className={field} name="newCategory" required maxLength={40} placeholder="Ej. Empapadores" /></Field>}
    <Field title="Marca y modelo"><input className={field} name="name" required maxLength={90} defaultValue={item?.name} placeholder={category === "Pañales" ? "Ej. Dodot Sensitive" : "Ej. Pampers Aqua Pure"} /></Field>
    <Field title={category === "Pañales" ? "Talla" : "Variante (opcional)"}><input className={field} name="size" required={category === "Pañales"} maxLength={35} defaultValue={item?.size} placeholder={category === "Pañales" ? "Ej. 3" : "Ej. Sin perfume"} /></Field>
    </FormSection>
    <FormSection icon={Check} title="Existencias" tint>
    <div className="grid grid-cols-2 gap-2">
      <Field title="Unidades en casa">{number("stock", item?.stock ?? 0, 0, 1000000, true)}</Field>
      <Field title="Avisar en la lista al llegar a">{number("minimum", item?.minimum ?? 0, 0, 1000000, true)}</Field>
    </div>
    </FormSection>
    <button className={`${primary} w-full sm:w-auto`} disabled={saving}>{saving ? "Guardando…" : "Guardar producto"}</button>
  </form>;
}

function OfferForm({ item, amounts, productId, products, offers, saving, onSave }: { item?: Offer; amounts?: OfferAmounts; productId?: string; products: Product[]; offers: Offer[]; saving: boolean; onSave: (o: Offer) => void }) {
  const [draft, setDraft] = useState<Offer | null>(null);
  const [regular, setRegular] = useState(item?.regular || false);
  function read(form: HTMLFormElement): Offer {
    const data = new FormData(form);
    return {
      id: item?.id || "draft", productId: asText(data, "productId"), shop: asText(data, "shop"), url: asText(data, "url"),
      date: asText(data, "date"), until: asText(data, "until"), packs: asNumber(data, "packs"), unitsPerPack: asNumber(data, "units"),
      price: cents(data, "price"), shipping: cents(data, "shipping"), freeUnits: asNumber(data, "freeUnits"), gift: asText(data, "gift"),
      terms: asText(data, "terms"), regular: data.get("kind") === "regular", bought: item?.bought || false,
    };
  }
  const selectedProductId = item?.productId || productId || products[0]?.id;
  const prefilled: Offer | undefined = amounts && selectedProductId ? { ...amounts, id: "draft", productId: selectedProductId, shop: "", url: "", gift: "", terms: "", date: today(), until: "", regular: false, bought: false } : undefined;
  const shown = draft || item || prefilled;
  const hasPrice = shown && Number.isFinite(shown.price) && Number.isFinite(shown.shipping) && total(shown) >= 0 && units(shown) > 0;
  const reference = hasPrice ? estimate(shown, offers) : null;
  return <form className="space-y-3" onChange={event => {
    const form = event.currentTarget;
    const value = read(form);
    if (!asText(new FormData(form), "price")) value.price = NaN;
    setDraft(value);
  }} onSubmit={event => {
    event.preventDefault();
    const o = read(event.currentTarget);
    onSave({ ...o, id: item?.id || crypto.randomUUID() });
  }}>
    <FormSection icon={Store} title="Producto y tienda">
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de precio">
      {([["deal", "Oferta"], ["regular", "Precio normal"]] as const).map(([value, name]) =>
        <label key={value} className="relative"><input type="radio" name="kind" value={value} checked={regular === (value === "regular")} onChange={event => setRegular(event.target.value === "regular")} className="peer sr-only" />
          <span className={`${secondary} w-full peer-checked:border-primary/40 peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:outline-2`}>{name}</span></label>)}
    </div>
    <Field title="Producto"><select className={field} name="productId" defaultValue={selectedProductId} required disabled={item?.bought}>
      {products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}</select>
      {item?.bought && <input type="hidden" name="productId" value={item.productId} />}
    </Field>
    <Field title="Tienda o web"><input className={field} name="shop" required maxLength={90} placeholder="Ej. Carrefour" defaultValue={item?.shop} /></Field>
    </FormSection>
    <FormSection icon={Calculator} title="Coste real" tint>
    <div className="grid grid-cols-2 gap-2">
      <Field title="Paquetes">{number("packs", item?.packs ?? amounts?.packs ?? 1, 1, 1000, true)}</Field>
      <Field title="Unidades por paquete">{number("units", item?.unitsPerPack ?? amounts?.unitsPerPack, 1, 10000, true)}</Field>
      <Field title="Precio total (€)">{money("price", item?.price ?? amounts?.price, true)}</Field>
      <Field title="Envío (€)">{money("shipping", item?.shipping ?? amounts?.shipping)}</Field>
    </div>
    <div className="rounded-xl border border-primary/20 bg-card p-3" aria-live="polite">
      <p className="mb-1 text-xs font-bold text-muted-foreground">Precio por unidad</p>
      {hasPrice ? <>
        <p className="flex flex-wrap items-baseline gap-x-2"><strong className="text-xl tabular-nums text-primary">{euros(unitCost(shown), 4)} / ud.</strong><span className="text-sm text-muted-foreground">{euros(total(shown))} por {units(shown)} ud.</span></p>
        <p className="mt-1 text-sm text-muted-foreground">{reference ? comparisonText(reference) : "Aún no hay otro precio comparable."}</p>
      </> : <p className="text-sm text-muted-foreground">Pon el precio y las unidades para ver el coste real.</p>}
    </div>
    </FormSection>
    <details className="rounded-xl border border-border bg-muted/30" open={amounts?.freeUnits ? true : undefined} onInvalid={event => { event.currentTarget.open = true; }}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-bold">
        <span>Regalos, enlace y condiciones <span className="mt-0.5 block text-xs font-normal text-muted-foreground">Fecha: {dateLabel(shown?.date || item?.date || today())}</span></span>
        <ChevronDown size={16} className="shrink-0" aria-hidden="true" />
      </summary>
      <div className="space-y-3 border-t border-border p-3">
      <Field title="Fecha del precio"><input className={field} name="date" type="date" required defaultValue={item?.date || today()} /></Field>

        <Field title="Válida hasta"><input className={field} name="until" type="date" min={shown?.date || item?.date || today()} defaultValue={item?.until} /></Field>
        <Field title="Unidades extra del mismo producto">{number("freeUnits", item?.freeUnits ?? amounts?.freeUnits, 0, 10000)}</Field>
        <Field title="Otro regalo (no descuenta del precio)"><input className={field} name="gift" maxLength={180} defaultValue={item?.gift} placeholder="Ej. Un paquete de toallitas" /></Field>
        <Field title="Enlace a la oferta"><input className={field} type="url" name="url" maxLength={1200} defaultValue={item?.url} placeholder="https://…" /></Field>
        <Field title="Condiciones"><textarea className={field} name="terms" maxLength={260} rows={2} defaultValue={item?.terms} placeholder="Ej. Solo con cupón o tarjeta de socio" /></Field>
      </div>
    </details>
    <button className={`${primary} w-full sm:w-auto`} disabled={saving}>{saving ? "Guardando…" : "Guardar precio"}<ArrowRight size={16} aria-hidden="true" /></button>
  </form>;
}

function comparisonText(ref: NonNullable<ReturnType<typeof estimate>>) {
  const base = ref.regular ? "precio normal anotado" : "historial (no precio normal)";
  const n = `${ref.count} ${ref.count === 1 ? "referencia" : "referencias"}`;
  if (ref.change === null) return `Referencia de 0 € · ${n}`;
  if (Math.abs(ref.change) < 1) return `Similar al ${base} · ${n}`;
  return `${Math.abs(Math.round(ref.change))}% ${ref.change < 0 ? "menos" : "más"} que el ${base} · ${n}`;
}

function OfferCard({ offer, product, offers, onEdit, onPurchase }: { offer: Offer; product: Product; offers: Offer[]; onEdit: () => void; onPurchase: () => void }) {
  const ref = estimate(offer, offers);
  const status = activity(offer);
  return <article className={`${surface} min-w-0 space-y-3 overflow-hidden p-3 sm:p-4`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0"><h3 className="break-words font-bold">{productName(product)}</h3><p className="break-words text-sm text-muted-foreground">{offer.shop} · {dateLabel(offer.date)}</p></div>
      <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${!offer.regular && status === "Vigente" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{offer.regular ? "Precio normal" : status}</span>
    </div>
    <div className="overflow-hidden rounded-xl border border-border bg-muted/35">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-2.5">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">Precio por unidad</p>
          <strong className="text-2xl font-black tabular-nums tracking-tight text-primary">{euros(unitCost(offer), 4)} / ud.</strong>
        </div>
        <span className="text-xs text-muted-foreground">{euros(total(offer))} por {units(offer)} ud.</span>
      </div>
      {ref ? <div className="border-t border-border bg-card px-3 py-2.5">
        <p className={`flex items-start gap-1.5 text-sm ${(ref.change ?? 0) <= -1 ? "font-bold text-emerald-700 dark:text-emerald-300" : (ref.change ?? 0) >= 1 ? "font-bold text-amber-800 dark:text-amber-300" : "text-muted-foreground"}`}><History size={15} className="mt-0.5 shrink-0" aria-hidden="true" />{comparisonText(ref)}</p>
        <PriceBars current={unitCost(offer)} baseline={ref.median} regular={ref.regular} />
      </div> : <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">Sin otro precio comparable</p>}
    </div>
    {offer.shipping > 0 && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Truck size={14} aria-hidden="true" />Incluye {euros(offer.shipping)} de envío</p>}
    {(offer.until || offer.gift || offer.terms || offer.freeUnits > 0 || offer.shipping > 0 || offer.url) && <details className="rounded-lg bg-muted/40">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between px-2 text-sm font-semibold">Datos de la oferta <ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="space-y-1 px-2 pb-2 text-sm text-muted-foreground break-words">
        <p>{offer.packs} × {offer.unitsPerPack} ud.{offer.freeUnits ? ` + ${offer.freeUnits} gratis` : ""}{offer.shipping ? ` · Envío: ${euros(offer.shipping)}` : ""}</p>
        {offer.until && <p>Hasta el {dateLabel(offer.until)}</p>}{offer.gift && <p>Regalo: {offer.gift}</p>}{offer.terms && <p>{offer.terms}</p>}
        {offer.url && <a className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-primary underline" href={offer.url} target="_blank" rel="noopener noreferrer">Abrir en la tienda <ExternalLink size={14} aria-hidden="true" /></a>}
      </div>
    </details>}
    <div className="flex flex-wrap items-center gap-2">
      <button className={secondary} onClick={onEdit}>Editar</button>
      {offer.bought ? <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><Check size={16} aria-hidden="true" />Compra anotada</span> :
        <button className={secondary} onClick={onPurchase}><Plus size={16} aria-hidden="true" />Anotar compra</button>}
    </div>
  </article>;
}
