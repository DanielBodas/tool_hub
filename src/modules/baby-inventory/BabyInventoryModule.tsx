"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Calculator, Check, ChevronDown, ExternalLink, Minus, Package, Plus, Tag } from "lucide-react";
import { activity, dateLabel, emptyInventory, estimate, euros, productName, today, total, unitCost, units, type Inventory, type Offer, type OfferAmounts, type Product } from "./model";

import { PriceCalculator } from "./PriceCalculator";
import { InventoryEmpty, PriceBars } from "./InventoryVisuals";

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
  const productById = new Map(inventory.products.map(p => [p.id, p]));
  const offers = inventory.offers.slice().reverse().filter(o => !filter || o.productId === filter)
    .sort((a, b) => (filter && cheapest ? unitCost(a) - unitCost(b) : 0) || b.date.localeCompare(a.date));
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
      <nav className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/50 p-1" aria-label="Compras de bebé">
        {([["stock", Package, "Inventario"], ["offers", Tag, "Ofertas"]] as const).map(([id, Icon, text]) =>
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setError(""); setNotice(""); }}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-bold ${tab === id ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}>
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
      {editor.kind === "offer" && <OfferForm item={editor.item} amounts={editor.amounts} productId={editor.productId} products={inventory.products} saving={saving} onSave={offer => {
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{inventory.products.length ? `${inventory.products.length} ${inventory.products.length === 1 ? "producto" : "productos"}` : "Pañales, toallitas y más"}</p>
        <button className={primary} onClick={() => open({ kind: "product" })}><Plus size={16} aria-hidden="true" />Producto</button>
      </div>
      {!inventory.products.length && <InventoryEmpty>Añade pañales por talla, toallitas o cualquier otro producto.</InventoryEmpty>}
      {categories.map(category => {
        const products = inventory.products.filter(p => p.category === category);
        return products.length > 0 && <div key={category} className="space-y-2">
          <h3 className="text-sm font-bold text-muted-foreground">{category}</h3>
          <div className={`${surface} divide-y divide-border`}>
          {products.map(p => <article key={p.id} className="min-w-0 p-3 sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="min-w-0 break-words font-bold leading-tight">{productName(p)}</h4>
                {p.stock <= p.minimum && <span className="mt-1 inline-block rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">{p.stock === 0 ? "Sin stock" : "Reponer"}</span>}
              </div>
              <p className="shrink-0 rounded-lg bg-primary/10 px-2.5 py-1 text-right text-primary"><strong className="text-xl font-black tabular-nums">{p.stock}</strong> <span className="text-xs font-semibold">ud.</span></p>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
              <div className="inline-flex shrink-0 items-center rounded-xl border border-border" role="group" aria-label="Ajuste rápido">
                <button className="flex min-h-11 items-center gap-0.5 px-2.5 text-sm font-bold disabled:opacity-40" disabled={saving || !p.stock} onClick={() => changeStock(p, -1)} aria-label={`Restar una unidad: ${productName(p)}`}><Minus size={13} aria-hidden="true" />1</button>
                <button className="flex min-h-11 items-center gap-0.5 border-l border-border px-2.5 text-sm font-bold text-primary disabled:opacity-40" disabled={saving} onClick={() => changeStock(p, 1)} aria-label={`Sumar una unidad: ${productName(p)}`}><Plus size={13} aria-hidden="true" />1</button>
              </div>
              <div className="flex gap-1.5">
                <button className={secondary} onClick={() => setAdjusting(adjusting === p.id ? "" : p.id)} aria-expanded={adjusting === p.id}>Ajustar</button>
                <button className="min-h-11 px-2 text-sm font-bold text-primary" onClick={() => open({ kind: "offer", productId: p.id })}>Precio</button>
              </div>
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{offers.length} {offers.length === 1 ? "precio guardado" : "precios guardados"}</p>
        <button className={primary} onClick={() => open(inventory.products.length ? { kind: "offer", productId: filter || undefined } : { kind: "product" })}><Plus size={16} aria-hidden="true" />{inventory.products.length ? "Anotar precio" : "Producto"}</button>
      </div>
      {(inventory.products.length > 1 || filter) && inventory.offers.length > 0 && <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Filtrar por producto" className={`${field} flex-1`} value={filter} onChange={event => setFilter(event.target.value)}><option value="">Todos los productos</option>
          {inventory.products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}</select>
        {filter && offers.length > 1 && <button className={secondary} aria-pressed={cheapest} onClick={() => setCheapest(value => !value)}>{cheapest ? "Por fecha" : "Más baratos"}</button>}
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
    <div className={`${surface} space-y-3 p-3 sm:p-4`}>
    <Field title="Categoría"><select className={field} value={category} onChange={e => setCategory(e.target.value)}>
      {categories.map(c => <option key={c}>{c}</option>)}<option value="">+ Nueva categoría</option></select></Field>
    {!category && <Field title="Nombre de la categoría"><input className={field} name="newCategory" required maxLength={40} placeholder="Ej. Empapadores" /></Field>}
    <Field title="Marca y modelo"><input className={field} name="name" required maxLength={90} defaultValue={item?.name} placeholder={category === "Pañales" ? "Ej. Dodot Sensitive" : "Ej. Pampers Aqua Pure"} /></Field>
    <Field title={category === "Pañales" ? "Talla" : "Variante (opcional)"}><input className={field} name="size" required={category === "Pañales"} maxLength={35} defaultValue={item?.size} placeholder={category === "Pañales" ? "Ej. 3" : "Ej. Sin perfume"} /></Field>
    <Field title="Unidades en casa">{number("stock", item?.stock ?? 0, 0, 1000000, true)}</Field>
    <details className="border-t border-border pt-1" onInvalid={event => { event.currentTarget.open = true; }}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold">Aviso de reposición <ChevronDown size={16} aria-hidden="true" /></summary>
      <Field title="Avisar en la lista al llegar a">{number("minimum", item?.minimum ?? 0, 0, 1000000, true)}</Field>
    </details>
    </div>
    <button className={`${primary} w-full sm:w-auto`} disabled={saving}>{saving ? "Guardando…" : "Guardar producto"}</button>
  </form>;
}

function OfferForm({ item, amounts, productId, products, saving, onSave }: { item?: Offer; amounts?: OfferAmounts; productId?: string; products: Product[]; saving: boolean; onSave: (o: Offer) => void }) {
  const [selected, setSelected] = useState(item?.productId || productId || products[0]?.id || "");
  const [draft, setDraft] = useState<Offer | null>(null);
  const initialAmounts = item ?? amounts;
  const initialPaid = initialAmounts ? initialAmounts.packs * initialAmounts.unitsPerPack : undefined;
  const selectedProduct = products.find(p => p.id === selected);
  const prefilled: Offer | undefined = initialAmounts && selected ? item ?? { ...initialAmounts, id:"draft", productId:selected, shop:"", date:today(), until:"", url:"", gift:"", terms:"", regular:false, bought:false } : undefined;
  const shown = draft ?? prefilled;
  const hasPrice = shown && Number.isFinite(shown.price) && Number.isFinite(shown.shipping) && total(shown) >= 0 && units(shown) > 0;

  function read(data: FormData): Offer {
    const paid = asNumber(data, "paid");
    const samePacking = initialAmounts && paid === initialPaid;
    return {
      id: item?.id || "draft", productId: asText(data, "productId"), shop: asText(data, "shop"), url: asText(data, "url"),
      date: asText(data, "date"), until: asText(data, "until"), packs: samePacking ? initialAmounts.packs : 1,
      unitsPerPack: samePacking ? initialAmounts.unitsPerPack : paid,
      price: asText(data, "price") ? cents(data, "price") : NaN, shipping: cents(data, "shipping"), freeUnits: asNumber(data, "freeUnits"),
      gift: asText(data, "gift"), terms: asText(data, "terms"), regular: data.get("regular") === "on", bought: item?.bought || false,
    };
  }
  const invalidQuantity = !!shown && shown.unitsPerPack > 10000;
  return <form className="space-y-3" onChange={event => {
    setDraft(read(new FormData(event.currentTarget)));
  }} onSubmit={event => {
    event.preventDefault();
    const o = read(new FormData(event.currentTarget));
    if (o.unitsPerPack > 10000) return;
    onSave({ ...o, id: item?.id || crypto.randomUUID() });
  }}>
    <div className={`${surface} space-y-3 p-3 sm:p-4`}>
      {products.length === 1 || item?.bought ? <>
        <p className="rounded-xl bg-muted/45 px-3 py-2 text-sm font-bold">{selectedProduct ? productName(selectedProduct) : "Producto"}</p>
        <input type="hidden" name="productId" value={selected} />
      </> : <details className="rounded-xl border border-border bg-muted/35">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold">
          <span className="min-w-0 break-words">{selectedProduct ? productName(selectedProduct) : "Producto"}</span><span className="shrink-0 text-primary">Cambiar</span>
        </summary>
        <div className="px-3 pb-3"><Field title="Producto"><select className={field} name="productId" value={selected} onChange={event => setSelected(event.target.value)} required>
          {products.map(p => <option key={p.id} value={p.id}>{productName(p)}</option>)}</select></Field></div>
      </details>}
      <div className="grid grid-cols-2 gap-2">
        <Field title="Precio total (€)">{money("price", initialAmounts?.price, true)}</Field>
        <Field title="Unidades pagadas">{number("paid", initialPaid, 1, Math.max(10000, initialPaid ?? 0), true)}</Field>
      </div>
      <Field title="Tienda o web"><input className={field} name="shop" required maxLength={90} placeholder="Ej. supermercado" defaultValue={item?.shop} /></Field>
      {invalidQuantity && <p role="alert" className="text-sm text-destructive">Usa hasta 10.000 unidades pagadas o conserva la cantidad anterior.</p>}
      <output className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/10 px-3 py-2" aria-live="polite">
        <span className="text-sm font-semibold">Precio por unidad</span>
        <strong className="text-xl font-black tabular-nums text-primary">{hasPrice ? `${euros(unitCost(shown), 4)} / ud.` : "—"}</strong>
      </output>
      <details className="border-t border-border pt-1" onInvalid={event => { event.currentTarget.open = true; }}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
          <span>{shown?.shipping || shown?.freeUnits ? [shown.shipping ? `${euros(shown.shipping)} de envío` : "", shown.freeUnits ? `${shown.freeUnits} ud. gratis` : ""].filter(Boolean).join(" · ") : "Añadir envío o unidades gratis"}</span>
          <ChevronDown size={16} className="shrink-0" aria-hidden="true" />
        </summary>
        <div className="grid grid-cols-2 gap-2 pb-2">
          <Field title="Envío (€)">{money("shipping", initialAmounts?.shipping)}</Field>
          <Field title="Unidades gratis">{number("freeUnits", initialAmounts?.freeUnits, 0, 10000)}</Field>
        </div>
      </details>
      <details className="border-t border-border pt-1" onInvalid={event => { event.currentTarget.open = true; }}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold">Fecha, enlace y otros detalles <ChevronDown size={16} aria-hidden="true" /></summary>
        <div className="space-y-3 pb-2">
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input name="regular" type="checkbox" defaultChecked={item?.regular} className="size-4 accent-primary" />Es un precio normal, no una oferta</label>
          <Field title="Fecha del precio"><input className={field} name="date" type="date" required defaultValue={item?.date || today()} /></Field>
          <Field title="Válida hasta"><input className={field} name="until" type="date" min={shown?.date || item?.date || today()} defaultValue={item?.until} /></Field>
          <Field title="Enlace a la oferta"><input className={field} type="url" name="url" maxLength={1200} defaultValue={item?.url} placeholder="https://…" /></Field>
          <Field title="Otro regalo (no descuenta del precio)"><input className={field} name="gift" maxLength={180} defaultValue={item?.gift} /></Field>
          <Field title="Condiciones"><textarea className={field} name="terms" maxLength={260} rows={2} defaultValue={item?.terms} /></Field>
        </div>
      </details>
    </div>
    <button className={`${primary} w-full sm:w-auto`} disabled={saving || invalidQuantity}>{saving ? "Guardando…" : "Guardar precio"}</button>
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
  return <article className={`${surface} min-w-0 space-y-2 p-3 sm:p-4`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 className="break-words font-bold leading-tight">{productName(product)}</h3>
        <p className="mt-1 break-words text-sm text-muted-foreground">{offer.shop} · {dateLabel(offer.date)}</p>
      </div>
      <div className="shrink-0 rounded-xl bg-primary/10 px-2.5 py-1.5 text-right text-primary">
        <strong className="text-xl font-black tabular-nums">{euros(unitCost(offer), 4)}</strong><span className="text-xs font-semibold"> / ud.</span>
      </div>
    </div>
    <p className="text-sm text-muted-foreground">{euros(total(offer))} · {units(offer)} ud.{offer.shipping > 0 ? " · envío incluido" : ""}</p>
    {ref && <p className={`text-sm font-semibold ${(ref.change ?? 0) <= -1 ? "text-emerald-700 dark:text-emerald-300" : (ref.change ?? 0) >= 1 ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground"}`}>{comparisonText(ref).split(" · ")[0]}</p>}
    <details className="rounded-xl bg-muted/35">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold">
        Detalles <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="space-y-2 border-t border-border px-3 pb-3 pt-2 text-sm">
        {ref ? <><PriceBars current={unitCost(offer)} baseline={ref.median} regular={ref.regular} /><p className="text-xs text-muted-foreground">{ref.count} {ref.count === 1 ? "referencia comparable" : "referencias comparables"}</p></> : <p className="text-muted-foreground">Sin otro precio comparable</p>}
        <p className="break-words text-muted-foreground">{offer.regular ? "Precio normal" : status}{offer.until ? ` · Hasta el ${dateLabel(offer.until)}` : ""}</p>
        <p className="break-words text-muted-foreground">{offer.packs * offer.unitsPerPack} ud. pagadas{offer.freeUnits ? ` + ${offer.freeUnits} gratis` : ""}{offer.shipping ? ` · Envío: ${euros(offer.shipping)}` : ""}</p>
        {offer.gift && <p className="break-words text-muted-foreground">Regalo: {offer.gift}</p>}{offer.terms && <p className="break-words text-muted-foreground">{offer.terms}</p>}
        {offer.url && <a className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-primary underline" href={offer.url} target="_blank" rel="noopener noreferrer">Abrir en la tienda <ExternalLink size={14} aria-hidden="true" /></a>}
        <div className="flex flex-wrap items-center gap-2">
          <button className={secondary} onClick={onEdit}>Editar</button>
          {offer.bought ? <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><Check size={16} aria-hidden="true" />Compra anotada</span> :
            <button className={secondary} onClick={onPurchase}><Plus size={16} aria-hidden="true" />Anotar compra</button>}
        </div>
      </div>
    </details>
  </article>;
}
